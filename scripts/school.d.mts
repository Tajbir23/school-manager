export interface SchoolConfigFile {
  name: string;
  nameEn: string;
  shortName: string;
  eiin: string;
  established: string;
  address: string;
  phone: string;
  email: string;
  headTitle: string;
  motto: string;
  about: string;
  appId: string;
  slug: string;
  apiUrl: string;
  githubRepo: string;
}
export const root: string;
export const schoolDir: string;
export function validateSchoolConfig(config: unknown): string[];
export function loadSchoolConfig(): SchoolConfigFile;
export function schoolLogoPath(): string;
