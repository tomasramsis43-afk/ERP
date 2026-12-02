import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateSavedReportDto, SAVED_PRESETS } from './dto/saved-report.dto';
import { PERIOD_GROUPS } from './dto/period-report-query.dto';

const MAX_PER_USER = 50;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Keeps only the known, validated filter fields so a saved report can never carry arbitrary data. */
export function sanitizeParams(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  const preset = raw.preset;
  if (preset !== undefined) {
    if (typeof preset !== 'string' || !(SAVED_PRESETS as readonly string[]).includes(preset)) throw new BadRequestException('invalid preset');
    out.preset = preset;
  }
  const group = raw.group;
  if (group !== undefined && group !== '') {
    if (typeof group !== 'string' || !(PERIOD_GROUPS as readonly string[]).includes(group)) throw new BadRequestException('invalid group');
    out.group = group;
  }
  const compare = raw.compare;
  if (compare !== undefined && compare !== '') {
    if (compare !== 'previous' && compare !== 'lastYear') throw new BadRequestException('invalid compare');
    out.compare = compare;
  }
  for (const k of ['from', 'to'] as const) {
    const v = raw[k];
    if (v === undefined || v === '') continue;
    if (typeof v !== 'string' || !DATE.test(v)) throw new BadRequestException(`${k} must be YYYY-MM-DD`);
    out[k] = v;
  }
  if (out.preset === 'custom' && (!out.from || !out.to)) throw new BadRequestException('custom range needs from and to');
  return out;
}

@Injectable()
export class SavedReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The caller's own saved reports plus the ones other users of the organization shared. */
  list(userId: string) {
    return this.prisma.savedReport.findMany({
      where: { OR: [{ createdById: userId }, { isShared: true }] },
      orderBy: [{ name: 'asc' }],
      select: { id: true, name: true, kind: true, params: true, isShared: true, createdById: true, createdAt: true },
    }).then((rows: { createdById: string }[]) => rows.map((r) => ({ ...r, mine: r.createdById === userId })));
  }

  async create(userId: string, dto: CreateSavedReportDto) {
    const params = sanitizeParams(dto.params);
    const count = await this.prisma.savedReport.count({ where: { createdById: userId } });
    if (count >= MAX_PER_USER) throw new BadRequestException(`at most ${MAX_PER_USER} saved reports per user`);
    const exists = await this.prisma.savedReport.findFirst({ where: { createdById: userId, name: dto.name }, select: { id: true } });
    if (exists) throw new ConflictException('a saved report with this name already exists');
    return this.prisma.savedReport.create({
      data: { name: dto.name, kind: dto.kind, params, isShared: dto.isShared ?? false, createdById: userId },
      select: { id: true, name: true, kind: true, params: true, isShared: true, createdAt: true },
    });
  }

  async remove(userId: string, id: string) {
    const row = await this.prisma.savedReport.findFirst({ where: { id }, select: { id: true, createdById: true } });
    if (!row) throw new NotFoundException('saved report not found');
    if (row.createdById !== userId) throw new ForbiddenException('only the owner can delete a saved report');
    await this.prisma.savedReport.delete({ where: { id } });
    return { deleted: true };
  }
}
