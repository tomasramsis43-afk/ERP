import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  list() { return this.prisma.organization.findMany({ orderBy: { createdAt: 'asc' } }); }
  get(id: string) { return this.prisma.organization.findUnique({ where: { id } }); }
  create(data: { name: string; slug: string; plan?: string }) {
    return this.prisma.organization.create({ data: { name: data.name, slug: data.slug, plan: data.plan ?? 'FREE' } });
  }
  update(id: string, data: Partial<{ name: string; plan: string; status: string }>) {
    return this.prisma.organization.update({ where: { id }, data });
  }
  async remove(id: string) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');
    await this.prisma.organization.delete({ where: { id } });
    return { deleted: true };
  }
}