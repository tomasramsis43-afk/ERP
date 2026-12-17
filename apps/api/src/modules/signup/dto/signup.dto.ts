import { IsEmail, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

export class SignupDto {
  @IsString() @MinLength(2) @MaxLength(120)
  companyName!: string;

  /** ISO 3166-1 alpha-2, e.g. EG. */
  @Matches(/^[A-Za-z]{2}$/)
  country!: string;

  /** ISO 4217, e.g. EGP. */
  @Matches(/^[A-Za-z]{3}$/)
  currency!: string;

  @IsString() @MinLength(2) @MaxLength(120)
  fullName!: string;

  @IsEmail() @MaxLength(254)
  email!: string;

  @IsString() @Length(10, 128)
  password!: string;
}
