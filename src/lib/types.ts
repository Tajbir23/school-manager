/** Fields every synced record carries. */
export interface SyncFields {
  id: string;
  /** Milliseconds since epoch (server-adjusted). Last write wins. */
  updatedAt: number;
  /** Soft delete flag (1 = deleted). */
  deleted: 0 | 1;
  /** 1 = changed locally and not yet sent to the cloud. */
  dirty: 0 | 1;
}

/** Role id: "admin", "accountant", "teacher" or the id of a custom role (see lib/permissions). */
export type Role = string;

/** One extra section on the website home page (history, admission info, facilities ...). */
export interface SiteSection {
  id: string;
  title: string;
  body: string;
}

/** Public website content, edited in the app under "ওয়েবসাইট". */
export interface SiteContent {
  motto: string;
  about: string;
  headMessage: string;
  /** Data URL (JPEG) or "". */
  headPhoto: string;
  officeHours: string;
  mapUrl: string;
  sections: SiteSection[];
  showStats: boolean;
  showNotices: boolean;
  showTeachers: boolean;
  showResults: boolean;
  /** Programmes, events and blog posts (কার্যক্রম ও ব্লগ). */
  showPosts: boolean;
}

export interface School extends SyncFields {
  name: string;
  nameEn: string;
  eiin: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  established: string;
  headName: string;
  headTitle: string;
  logo: string;
  academicYear: number;
  receiptNote: string;
  /** Website content (missing on data from older versions). */
  site?: Partial<SiteContent>;
}

export interface User extends SyncFields {
  username: string;
  name: string;
  role: Role;
  passwordHash: string;
  salt: string;
  active: boolean;
}

export interface ClassRoom extends SyncFields {
  name: string;
  order: number;
  sections: string[];
}

export interface Subject extends SyncFields {
  classId: string;
  name: string;
  code: string;
  fullMarks: number;
  passMarks: number;
  /** 4th / optional subject (only GP above 2 is added). */
  optional: boolean;
  order: number;
}

export type Gender = "male" | "female" | "other";
export type StudentStatus = "active" | "inactive";

export interface Student extends SyncFields {
  studentId: string;
  name: string;
  nameEn: string;
  fatherName: string;
  motherName: string;
  guardianPhone: string;
  dob: string;
  gender: Gender;
  religion: string;
  bloodGroup: string;
  birthRegNo: string;
  address: string;
  classId: string;
  section: string;
  roll: number;
  session: number;
  admissionDate: string;
  photo: string;
  status: StudentStatus;
  /** Percentage discount on monthly fees (50 = half free, 100 = full free). */
  feeDiscountPct: number;
  notes: string;
}

export interface Staff extends SyncFields {
  name: string;
  designation: string;
  kind: "teacher" | "staff";
  phone: string;
  email: string;
  nid: string;
  joiningDate: string;
  salary: number;
  subject: string;
  qualification: string;
  address: string;
  photo: string;
  status: "active" | "inactive";
}

export type AttendanceMark = "P" | "A" | "L";

export interface Attendance extends SyncFields {
  date: string;
  classId: string;
  section: string;
  /** student id -> mark */
  marks: Record<string, AttendanceMark>;
}

export interface FeeHead extends SyncFields {
  name: string;
  monthly: boolean;
  defaultAmount: number;
  /** class id -> amount (overrides defaultAmount) */
  classAmounts: Record<string, number>;
  order: number;
}

export type PayMethod = "cash" | "bkash" | "nagad" | "rocket" | "bank";

export interface PaymentItem {
  headId: string;
  headName: string;
  /** YYYY-MM for monthly heads */
  month: string | null;
  amount: number;
}

export interface Payment extends SyncFields {
  receiptNo: string;
  studentId: string;
  classId: string;
  date: string;
  items: PaymentItem[];
  subtotal: number;
  discount: number;
  total: number;
  method: PayMethod;
  note: string;
  collectedBy: string;
}

export interface Exam extends SyncFields {
  name: string;
  year: number;
  startDate: string;
  classIds: string[];
  /** Results can be looked up on the website. */
  published?: boolean;
}

export interface Marks extends SyncFields {
  examId: string;
  studentId: string;
  classId: string;
  /** subject id -> obtained marks (null = absent / not entered) */
  marks: Record<string, number | null>;
}

export interface Transaction extends SyncFields {
  date: string;
  type: "income" | "expense";
  category: string;
  amount: number;
  method: PayMethod;
  note: string;
  staffId: string;
  /** YYYY-MM for salary payments, otherwise "" */
  month: string;
}

export interface Notice extends SyncFields {
  title: string;
  body: string;
  date: string;
  pinned: boolean;
  /** Shown on the website notice board. */
  public?: boolean;
}

export interface RoleRecord extends SyncFields {
  name: string;
  /** Permission keys (lib/permissions). */
  permissions: string[];
}

export type PostKind = "program" | "event" | "blog";

/** A programme, event or blog post for the website, written in the app. */
export interface Post extends SyncFields {
  kind: PostKind;
  title: string;
  /** Short text for lists and link previews; "" = taken from the start of the body. */
  summary: string;
  body: string;
  /** Date of writing (YYYY-MM-DD); lists are ordered by it. */
  date: string;
  /** When the programme or event takes place (YYYY-MM-DD or ""). */
  eventDate: string;
  /** Free text such as "সকাল ১০টা". */
  eventTime: string;
  place: string;
  author: string;
  /** Shown on the website; false = draft. */
  published: boolean;
  /** Pictures in display order (records in postImages); the first one is the cover. */
  images: { id: string; caption: string }[];
}

/** One picture of a post, kept in its own record so a post never exceeds the sync size limit. Never edited, only added or deleted. */
export interface PostImage extends SyncFields {
  postId: string;
  /** JPEG data URL, at most about 1280px. */
  data: string;
  /** Small JPEG data URL for lists. */
  thumb: string;
}

export interface TableTypes {
  school: School;
  users: User;
  classes: ClassRoom;
  subjects: Subject;
  students: Student;
  staff: Staff;
  attendance: Attendance;
  feeHeads: FeeHead;
  payments: Payment;
  exams: Exam;
  marks: Marks;
  transactions: Transaction;
  notices: Notice;
  roles: RoleRecord;
  posts: Post;
  postImages: PostImage;
}

/** What travels over the wire (no local `dirty` flag). */
export interface SyncChange {
  tbl: string;
  id: string;
  updatedAt: number;
  deleted: boolean;
  data: Record<string, unknown>;
}
