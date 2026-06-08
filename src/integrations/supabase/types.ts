export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      class_announcements: {
        Row: {
          class_id: string
          content: string | null
          created_at: string | null
          id: string
          title: string
          tutor_id: string
          updated_at: string | null
        }
        Insert: {
          class_id: string
          content?: string | null
          created_at?: string | null
          id?: string
          title: string
          tutor_id: string
          updated_at?: string | null
        }
        Update: {
          class_id?: string
          content?: string | null
          created_at?: string | null
          id?: string
          title?: string
          tutor_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_announcements_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_logs: {
        Row: {
          class_id: string
          content: string | null
          created_at: string
          homework_assigned: string | null
          id: string
          next_plan: string | null
          notes: string | null
          session_date: string
          session_number: number | null
          tutor_id: string
          updated_at: string
        }
        Insert: {
          class_id: string
          content?: string | null
          created_at?: string
          homework_assigned?: string | null
          id?: string
          next_plan?: string | null
          notes?: string | null
          session_date?: string
          session_number?: number | null
          tutor_id: string
          updated_at?: string
        }
        Update: {
          class_id?: string
          content?: string | null
          created_at?: string
          homework_assigned?: string | null
          id?: string
          next_plan?: string | null
          notes?: string | null
          session_date?: string
          session_number?: number | null
          tutor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_logs_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_members: {
        Row: {
          class_id: string
          id: string
          joined_at: string
          student_id: string
        }
        Insert: {
          class_id: string
          id?: string
          joined_at?: string
          student_id: string
        }
        Update: {
          class_id?: string
          id?: string
          joined_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_members_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          category: string | null
          color: string | null
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          max_students: number | null
          name: string
          schedule_time: string | null
          start_date: string | null
          tutor_id: string
          updated_at: string
          zoom_link: string | null
        }
        Insert: {
          category?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          max_students?: number | null
          name: string
          schedule_time?: string | null
          start_date?: string | null
          tutor_id: string
          updated_at?: string
          zoom_link?: string | null
        }
        Update: {
          category?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          max_students?: number | null
          name?: string
          schedule_time?: string | null
          start_date?: string | null
          tutor_id?: string
          updated_at?: string
          zoom_link?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      goodnotes_links: {
        Row: {
          course: string
          created_at: string
          id: string
          link: string
          student_id: string
          updated_at: string
        }
        Insert: {
          course: string
          created_at?: string
          id?: string
          link: string
          student_id: string
          updated_at?: string
        }
        Update: {
          course?: string
          created_at?: string
          id?: string
          link?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      homework_assignments: {
        Row: {
          assigned_by: string
          blind_review: boolean
          class_id: string | null
          created_at: string
          due_date: string | null
          explanations_released: boolean
          id: string
          note: string | null
          status: string
          student_id: string
          updated_at: string
        }
        Insert: {
          assigned_by: string
          blind_review?: boolean
          class_id?: string | null
          created_at?: string
          due_date?: string | null
          explanations_released?: boolean
          id?: string
          note?: string | null
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          assigned_by?: string
          blind_review?: boolean
          class_id?: string | null
          created_at?: string
          due_date?: string | null
          explanations_released?: boolean
          id?: string
          note?: string | null
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      homework_problems: {
        Row: {
          assignment_id: string
          id: string
          order_index: number
          problem_uid: string
        }
        Insert: {
          assignment_id: string
          id?: string
          order_index?: number
          problem_uid: string
        }
        Update: {
          assignment_id?: string
          id?: string
          order_index?: number
          problem_uid?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_problems_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "homework_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          approved: boolean
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string
          goodnotes_link: string | null
          id: string
          plan: string
          role: string
          subject: string | null
          tutor_notes: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          approved?: boolean
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email: string
          goodnotes_link?: string | null
          id?: string
          plan?: string
          role?: string
          subject?: string | null
          tutor_notes?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approved?: boolean
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string
          goodnotes_link?: string | null
          id?: string
          plan?: string
          role?: string
          subject?: string | null
          tutor_notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      question_statuses: {
        Row: {
          confidence_level: number | null
          created_at: string
          id: string
          option_explanations: Json | null
          original_answer: string | null
          passage_summary: string | null
          question_id: string
          reason_wrong: string | null
          review_note: string | null
          review_time_spent_seconds: number | null
          status: string
          student_answer: string | null
          student_id: string
          time_spent_seconds: number | null
          updated_at: string
        }
        Insert: {
          confidence_level?: number | null
          created_at?: string
          id?: string
          option_explanations?: Json | null
          original_answer?: string | null
          passage_summary?: string | null
          question_id: string
          reason_wrong?: string | null
          review_note?: string | null
          review_time_spent_seconds?: number | null
          status?: string
          student_answer?: string | null
          student_id: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Update: {
          confidence_level?: number | null
          created_at?: string
          id?: string
          option_explanations?: Json | null
          original_answer?: string | null
          passage_summary?: string | null
          question_id?: string
          reason_wrong?: string | null
          review_note?: string | null
          review_time_spent_seconds?: number | null
          status?: string
          student_answer?: string | null
          student_id?: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      self_study_daily_plans: {
        Row: {
          created_at: string
          id: string
          plan_date: string
          student_id: string
          topic_ids: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          plan_date?: string
          student_id: string
          topic_ids?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          plan_date?: string
          student_id?: string
          topic_ids?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      student_surveys: {
        Row: {
          blind_review_experience: string
          created_at: string
          explain_abcd_confidence: string
          explain_wrong: string
          frustrations: string
          grade: string
          harder_section_behavior: string
          hardest_digital_sat: string
          hardest_part_rw: string
          id: string
          learning_style: string
          main_goal: string
          recent_sat_score: string | null
          rw_approach: string
          sat_experience: string
          student_id: string
          time_management: string
          updated_at: string
          weekly_study_hours: string
          writing_homework_pref: string
          wrong_answer_behavior: string
        }
        Insert: {
          blind_review_experience: string
          created_at?: string
          explain_abcd_confidence: string
          explain_wrong: string
          frustrations: string
          grade: string
          harder_section_behavior: string
          hardest_digital_sat: string
          hardest_part_rw: string
          id?: string
          learning_style: string
          main_goal: string
          recent_sat_score?: string | null
          rw_approach: string
          sat_experience: string
          student_id: string
          time_management: string
          updated_at?: string
          weekly_study_hours: string
          writing_homework_pref: string
          wrong_answer_behavior: string
        }
        Update: {
          blind_review_experience?: string
          created_at?: string
          explain_abcd_confidence?: string
          explain_wrong?: string
          frustrations?: string
          grade?: string
          harder_section_behavior?: string
          hardest_digital_sat?: string
          hardest_part_rw?: string
          id?: string
          learning_style?: string
          main_goal?: string
          recent_sat_score?: string | null
          rw_approach?: string
          sat_experience?: string
          student_id?: string
          time_management?: string
          updated_at?: string
          weekly_study_hours?: string
          writing_homework_pref?: string
          wrong_answer_behavior?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      topic_problems: {
        Row: {
          created_at: string
          id: string
          order_index: number
          problem_uid: string
          topic_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          order_index?: number
          problem_uid: string
          topic_id: string
        }
        Update: {
          created_at?: string
          id?: string
          order_index?: number
          problem_uid?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_problems_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          created_at: string
          estimated_minutes: number
          id: string
          order_index: number
          subject: string
          topic_name: string
          topic_number: string
          unit_name: string
          unit_number: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          estimated_minutes?: number
          id?: string
          order_index?: number
          subject: string
          topic_name: string
          topic_number: string
          unit_name: string
          unit_number: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          estimated_minutes?: number
          id?: string
          order_index?: number
          subject?: string
          topic_name?: string
          topic_number?: string
          unit_name?: string
          unit_number?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_set_user_role: {
        Args: { _approved: boolean; _role: string; _target_user_id: string }
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      is_class_member: {
        Args: { _class_id: string; _user_id: string }
        Returns: boolean
      }
      is_tutor: { Args: { _user_id: string }; Returns: boolean }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
