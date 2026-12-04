export type Role = "admin" | "teacher" | "student";

export interface AccountUser {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  promotion?: number | null;
}

export interface Promotion { id: number; label: string; name: string; filiere: number; filiere_name: string; academic_year: string; }

export interface Course {
  id: number; title: string; description: string;
  teacher: number; teacher_email: string; enrollment_count: number;
  promotions: number[]; promotion_labels: string[];
}

export interface Enrollment {
  id: number;
  course: number;
  student: number;
  student_email: string;
  created_at: string;
}
export interface CourseMaterial {
  id: number;
  filename: string;
  file_type: string;
  file_size: number;
  created_at: string;
  download_url?: string | null;
}

export interface Exam {
  id: number; course: number; title: string; instructions: string;
  duration_minutes: number; opens_at: string; closes_at: string;
  status: "draft" | "published" | "closed";
  registration_status?: "pending" | "approved" | "rejected" | null;
  course_title?: string;
  teacher_name?: string;
}

export interface ExamResult {
  attempt_id: number;
  total_points: number;
  final_score: string;
  pending: number;
  corrected: boolean;
}

export interface QuestionOption { id?: number; text: string; is_correct?: boolean; order?: number; }
export interface Question {
  id: number; exam: number; prompt: string; type: "mcq_single" | "mcq_multiple" | "text";
  points: number; order: number; rubric?: string; options?: QuestionOption[];
}

export interface Attempt {
  id: number; exam: number; student: number; started_at: string;
  submitted_at: string | null; status: "in_progress" | "submitted" | "corrected";
  deadline: string; student_email?: string; answers?: Answer[]; events?: EventLog[];
  score_summary?: { total_points: number; final_score: string; pending: number; corrected: boolean };
}

export interface Answer {
  id: number; question: number; text_answer: string;
  selected_option_ids: number[]; updated_at: string; final_score?: string | null; final_comment?: string;
}

export interface EventLog {
  id: number; kind: string; metadata: Record<string, any>; created_at: string;
}
