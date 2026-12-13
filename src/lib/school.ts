import config from "../../school/config.json";

/** The school this build is made for (school/config.json). Every school gets its own build. */
export interface SchoolConfig {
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

export const SCHOOL: SchoolConfig = config;

/** Logo generated from school/logo.(png|svg) by `npm run icons`; used when no logo was uploaded in Settings. */
export const SCHOOL_LOGO = "/icon-192.png";
