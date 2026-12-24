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
      access_codes: {
        Row: {
          coach_id: string
          code: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          kind: string
          note: string | null
          partner_commission_bp: number | null
          partner_id: string | null
          status: string
          student_id: string | null
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          partner_commission_bp?: number | null
          partner_id?: string | null
          status?: string
          student_id?: string | null
          used_at?: string | null
        }
        Update: {
          coach_id?: string
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          partner_commission_bp?: number | null
          partner_id?: string | null
          status?: string
          student_id?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "access_codes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partner_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      access_logs: {
        Row: {
          accessed_at: string
          email: string | null
          full_name: string | null
          id: string
          ip_address: string | null
          role: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          ip_address?: string | null
          role?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          accessed_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          ip_address?: string | null
          role?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          target_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      anamnesis: {
        Row: {
          ai_flags: NonNullable<Json>
          ai_summary: string | null
          arm_flexed: number | null
          arm_relaxed: number | null
          baseline_metrics: NonNullable<Json>
          body_fat: number | null
          coach_id: string | null
          created_at: string
          id: string
          payload: NonNullable<Json>
          self_reported_source: string | null
          student_edit_count: number
          student_id: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_flags?: NonNullable<Json>
          ai_summary?: string | null
          arm_flexed?: number | null
          arm_relaxed?: number | null
          baseline_metrics?: NonNullable<Json>
          body_fat?: number | null
          coach_id?: string | null
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          self_reported_source?: string | null
          student_edit_count?: number
          student_id: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          ai_flags?: NonNullable<Json>
          ai_summary?: string | null
          arm_flexed?: number | null
          arm_relaxed?: number | null
          baseline_metrics?: NonNullable<Json>
          body_fat?: number | null
          coach_id?: string | null
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          self_reported_source?: string | null
          student_edit_count?: number
          student_id?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      announcement_feedback: {
        Row: {
          announcement_id: string
          answer: string
          comment: string | null
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          answer: string
          comment?: string | null
          created_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          answer?: string
          comment?: string | null
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_feedback_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "app_announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_views: {
        Row: {
          announcement_id: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_views_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "app_announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      app_announcements: {
        Row: {
          ask_feedback: boolean
          audience: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean
          published_at: string
          slides: NonNullable<Json>
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ask_feedback?: boolean
          audience?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          published_at?: string
          slides: NonNullable<Json>
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          ask_feedback?: boolean
          audience?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          published_at?: string
          slides?: NonNullable<Json>
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      avatar_customization: {
        Row: {
          clothing_color: string
          eye_color: string
          hair_color: string
          hair_style: string
          id: string
          nail_color: string | null
          shoe_accent_color: string
          shoe_color: string
          skin_color: string
          updated_at: string
          user_id: string
          water_bottle_color: string
        }
        ComputedFields: never
        Insert: {
          clothing_color?: string
          eye_color?: string
          hair_color?: string
          hair_style?: string
          id?: string
          nail_color?: string | null
          shoe_accent_color?: string
          shoe_color?: string
          skin_color?: string
          updated_at?: string
          user_id: string
          water_bottle_color?: string
        }
        Update: {
          clothing_color?: string
          eye_color?: string
          hair_color?: string
          hair_style?: string
          id?: string
          nail_color?: string | null
          shoe_accent_color?: string
          shoe_color?: string
          skin_color?: string
          updated_at?: string
          user_id?: string
          water_bottle_color?: string
        }
        Relationships: []
      }
      body_measurements: {
        Row: {
          arm: number | null
          back: number | null
          body_fat_percentage: number | null
          calf: number | null
          chest: number | null
          created_at: string
          forearm: number | null
          hip: number | null
          id: string
          measurement_date: string
          neck: number | null
          thigh: number | null
          user_id: string
          waist: number | null
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          arm?: number | null
          back?: number | null
          body_fat_percentage?: number | null
          calf?: number | null
          chest?: number | null
          created_at?: string
          forearm?: number | null
          hip?: number | null
          id?: string
          measurement_date?: string
          neck?: number | null
          thigh?: number | null
          user_id: string
          waist?: number | null
          weight?: number | null
        }
        Update: {
          arm?: number | null
          back?: number | null
          body_fat_percentage?: number | null
          calf?: number | null
          chest?: number | null
          created_at?: string
          forearm?: number | null
          hip?: number | null
          id?: string
          measurement_date?: string
          neck?: number | null
          thigh?: number | null
          user_id?: string
          waist?: number | null
          weight?: number | null
        }
        Relationships: []
      }
      busy_week_assignments: {
        Row: {
          coach_id: string
          created_at: string
          customized: boolean
          enabled: boolean
          id: string
          kind: string
          payload: NonNullable<Json>
          plan_id: string | null
          plan_name: string
          plan_synced_at: string | null
          student_id: string
          student_on: boolean
          student_on_since: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id?: string
          created_at?: string
          customized?: boolean
          enabled?: boolean
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          plan_id?: string | null
          plan_name?: string
          plan_synced_at?: string | null
          student_id: string
          student_on?: boolean
          student_on_since?: string | null
          updated_at?: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          customized?: boolean
          enabled?: boolean
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          plan_id?: string | null
          plan_name?: string
          plan_synced_at?: string | null
          student_id?: string
          student_on?: boolean
          student_on_since?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "busy_week_assignments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "busy_week_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      busy_week_drafts: {
        Row: {
          coach_id: string
          draft: NonNullable<Json>
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          draft: NonNullable<Json>
          student_id: string
          updated_at?: string
        }
        Update: {
          coach_id?: string
          draft?: NonNullable<Json>
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      busy_week_plans: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          kind: string
          name: string
          payload: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id?: string
          created_at?: string
          id?: string
          kind?: string
          name: string
          payload?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
          payload?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      check_ins: {
        Row: {
          ai_feedback_draft: string | null
          arm_flexed: number | null
          arm_relaxed: number | null
          body_fat: number | null
          coach_feedback: string | null
          coach_id: string | null
          coach_reaction: string | null
          created_at: string
          current_metrics: NonNullable<Json>
          edit_count: number
          feedback_read_at: string | null
          id: string
          payload: NonNullable<Json>
          photo_url: string | null
          student_id: string
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_feedback_draft?: string | null
          arm_flexed?: number | null
          arm_relaxed?: number | null
          body_fat?: number | null
          coach_feedback?: string | null
          coach_id?: string | null
          coach_reaction?: string | null
          created_at?: string
          current_metrics?: NonNullable<Json>
          edit_count?: number
          feedback_read_at?: string | null
          id?: string
          payload?: NonNullable<Json>
          photo_url?: string | null
          student_id: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          ai_feedback_draft?: string | null
          arm_flexed?: number | null
          arm_relaxed?: number | null
          body_fat?: number | null
          coach_feedback?: string | null
          coach_id?: string | null
          coach_reaction?: string | null
          created_at?: string
          current_metrics?: NonNullable<Json>
          edit_count?: number
          feedback_read_at?: string | null
          id?: string
          payload?: NonNullable<Json>
          photo_url?: string | null
          student_id?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      checkin_ai_adjustment_draft: {
        Row: {
          action: string
          action_rationale: string | null
          check_in_id: string
          estrategia_identificada: string | null
          generated_at: string
          id: string
          resumo: string | null
          sugestoes: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action?: string
          action_rationale?: string | null
          check_in_id: string
          estrategia_identificada?: string | null
          generated_at?: string
          id?: string
          resumo?: string | null
          sugestoes?: NonNullable<Json>
        }
        Update: {
          action?: string
          action_rationale?: string | null
          check_in_id?: string
          estrategia_identificada?: string | null
          generated_at?: string
          id?: string
          resumo?: string | null
          sugestoes?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "checkin_ai_adjustment_draft_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: true
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_ai_insights: {
        Row: {
          check_in_id: string
          generated_at: string
          id: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          check_in_id: string
          generated_at?: string
          id?: string
          summary?: NonNullable<Json>
        }
        Update: {
          check_in_id?: string
          generated_at?: string
          id?: string
          summary?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "checkin_ai_insights_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: true
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_photo_analysis: {
        Row: {
          check_in_id: string
          generated_at: string
          id: string
          photos_fingerprint: string | null
          posture: Json | null
          posture_generated_at: string | null
          reliability: number | null
          tags: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          check_in_id: string
          generated_at?: string
          id?: string
          photos_fingerprint?: string | null
          posture?: Json | null
          posture_generated_at?: string | null
          reliability?: number | null
          tags?: NonNullable<Json>
        }
        Update: {
          check_in_id?: string
          generated_at?: string
          id?: string
          photos_fingerprint?: string | null
          posture?: Json | null
          posture_generated_at?: string | null
          reliability?: number | null
          tags?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "checkin_photo_analysis_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: true
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_reminder_log: {
        Row: {
          coach_id: string | null
          created_at: string
          days_since_feedback: number | null
          email_type: string
          id: string
          reference_date: string
          student_id: string
          variant_index: number | null
        }
        ComputedFields: never
        Insert: {
          coach_id?: string | null
          created_at?: string
          days_since_feedback?: number | null
          email_type: string
          id?: string
          reference_date?: string
          student_id: string
          variant_index?: number | null
        }
        Update: {
          coach_id?: string | null
          created_at?: string
          days_since_feedback?: number | null
          email_type?: string
          id?: string
          reference_date?: string
          student_id?: string
          variant_index?: number | null
        }
        Relationships: []
      }
      coach_ai_profile: {
        Row: {
          cadence: string | null
          coach_id: string
          display_name: string
          exercise_key: string
          reps: string | null
          rest: string | null
          sample_count: number
          sets: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cadence?: string | null
          coach_id: string
          display_name: string
          exercise_key: string
          reps?: string | null
          rest?: string | null
          sample_count?: number
          sets?: string | null
          updated_at?: string
        }
        Update: {
          cadence?: string | null
          coach_id?: string
          display_name?: string
          exercise_key?: string
          reps?: string | null
          rest?: string | null
          sample_count?: number
          sets?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      coach_contract_settings: {
        Row: {
          coach_id: string
          company_name: string | null
          document: string | null
          instagram: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          company_name?: string | null
          document?: string | null
          instagram?: string | null
          updated_at?: string
        }
        Update: {
          coach_id?: string
          company_name?: string | null
          document?: string | null
          instagram?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      coach_exercise_notes: {
        Row: {
          audio_path: string | null
          coach_id: string
          exercise_key: string
          exercise_name: string | null
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          coach_id: string
          exercise_key: string
          exercise_name?: string | null
          notes?: string | null
          updated_at?: string
        }
        Update: {
          audio_path?: string | null
          coach_id?: string
          exercise_key?: string
          exercise_name?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      coach_exercise_substitutions: {
        Row: {
          coach_id: string
          confirmation_count: number
          last_confirmed_at: string
          source_exercise_key: string
          substitute_exercise_key: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          confirmation_count?: number
          last_confirmed_at?: string
          source_exercise_key: string
          substitute_exercise_key: string
        }
        Update: {
          coach_id?: string
          confirmation_count?: number
          last_confirmed_at?: string
          source_exercise_key?: string
          substitute_exercise_key?: string
        }
        Relationships: []
      }
      coach_fatigue_alerts: {
        Row: {
          alert_type: string
          coach_id: string
          context: NonNullable<Json>
          created_at: string
          id: string
          is_read: boolean
          message: string
          resolved_at: string | null
          severity: string
          student_id: string
          suggestion: string | null
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          coach_id: string
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          resolved_at?: string | null
          severity?: string
          student_id: string
          suggestion?: string | null
        }
        Update: {
          alert_type?: string
          coach_id?: string
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          resolved_at?: string | null
          severity?: string
          student_id?: string
          suggestion?: string | null
        }
        Relationships: []
      }
      coach_finances: {
        Row: {
          amount: number
          amount_cents: number | null
          applied_at: string | null
          card_installments: number | null
          charge_kind: string | null
          checkout_created_at: string | null
          checkout_slug: string | null
          checkout_url: string | null
          coach_id: string
          created_at: string
          cycle_number: number | null
          description: string
          discount_cents: number | null
          discount_note: string | null
          due_date: string | null
          external_id: string | null
          id: string
          list_price_cents: number | null
          mercado_pago_payment_id: string | null
          mercado_pago_preference_id: string | null
          mercado_pago_status: string | null
          paid_at: string | null
          payment_method: string | null
          period_deferred: boolean
          period_end: string | null
          period_start: string | null
          plan_cycle_months: number | null
          plan_name_snapshot: string | null
          plan_slug: string | null
          provider: string | null
          receipt_url: string | null
          source: string | null
          status: string
          student_id: string | null
          subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          amount_cents?: number | null
          applied_at?: string | null
          card_installments?: number | null
          charge_kind?: string | null
          checkout_created_at?: string | null
          checkout_slug?: string | null
          checkout_url?: string | null
          coach_id: string
          created_at?: string
          cycle_number?: number | null
          description: string
          discount_cents?: number | null
          discount_note?: string | null
          due_date?: string | null
          external_id?: string | null
          id?: string
          list_price_cents?: number | null
          mercado_pago_payment_id?: string | null
          mercado_pago_preference_id?: string | null
          mercado_pago_status?: string | null
          paid_at?: string | null
          payment_method?: string | null
          period_deferred?: boolean
          period_end?: string | null
          period_start?: string | null
          plan_cycle_months?: number | null
          plan_name_snapshot?: string | null
          plan_slug?: string | null
          provider?: string | null
          receipt_url?: string | null
          source?: string | null
          status?: string
          student_id?: string | null
          subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_cents?: number | null
          applied_at?: string | null
          card_installments?: number | null
          charge_kind?: string | null
          checkout_created_at?: string | null
          checkout_slug?: string | null
          checkout_url?: string | null
          coach_id?: string
          created_at?: string
          cycle_number?: number | null
          description?: string
          discount_cents?: number | null
          discount_note?: string | null
          due_date?: string | null
          external_id?: string | null
          id?: string
          list_price_cents?: number | null
          mercado_pago_payment_id?: string | null
          mercado_pago_preference_id?: string | null
          mercado_pago_status?: string | null
          paid_at?: string | null
          payment_method?: string | null
          period_deferred?: boolean
          period_end?: string | null
          period_start?: string | null
          plan_cycle_months?: number | null
          plan_name_snapshot?: string | null
          plan_slug?: string | null
          provider?: string | null
          receipt_url?: string | null
          source?: string | null
          status?: string
          student_id?: string | null
          subscription_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      coach_insights: {
        Row: {
          coach_id: string
          confianca: string
          fontes: NonNullable<Json>
          generated_at: string
          id: string
          interpretacao: string
          observacoes: NonNullable<Json>
          resumo: string
          situacao: string
          student_id: string
          sugestao: string | null
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          confianca?: string
          fontes?: NonNullable<Json>
          generated_at?: string
          id?: string
          interpretacao?: string
          observacoes?: NonNullable<Json>
          resumo?: string
          situacao?: string
          student_id: string
          sugestao?: string | null
        }
        Update: {
          coach_id?: string
          confianca?: string
          fontes?: NonNullable<Json>
          generated_at?: string
          id?: string
          interpretacao?: string
          observacoes?: NonNullable<Json>
          resumo?: string
          situacao?: string
          student_id?: string
          sugestao?: string | null
        }
        Relationships: []
      }
      coach_invites: {
        Row: {
          created_at: string
          created_by: string
          email: string | null
          expires_at: string
          id: string
          lifetime: boolean
          note: string | null
          token: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          email?: string | null
          expires_at: string
          id?: string
          lifetime?: boolean
          note?: string | null
          token: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          email?: string | null
          expires_at?: string
          id?: string
          lifetime?: boolean
          note?: string | null
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      coach_leads: {
        Row: {
          coach_id: string
          created_at: string
          email: string | null
          full_name: string
          id: string
          notes: string | null
          source: string | null
          status: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          notes?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          coach_id?: string
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          notes?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      coach_notifications: {
        Row: {
          coach_id: string
          context: string
          created_at: string
          id: string
          is_read: boolean | null
          message: string
          student_id: string | null
          student_name: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          context: string
          created_at?: string
          id?: string
          is_read?: boolean | null
          message: string
          student_id?: string | null
          student_name: string
        }
        Update: {
          coach_id?: string
          context?: string
          created_at?: string
          id?: string
          is_read?: boolean | null
          message?: string
          student_id?: string | null
          student_name?: string
        }
        Relationships: []
      }
      coach_photo_annotations: {
        Row: {
          annotations: NonNullable<Json>
          coach_id: string
          coach_note: string | null
          created_at: string
          id: string
          pose: string
          source_id: string
          source_kind: string
          student_id: string
          updated_at: string
          visual_degree: string
        }
        ComputedFields: never
        Insert: {
          annotations?: NonNullable<Json>
          coach_id: string
          coach_note?: string | null
          created_at?: string
          id?: string
          pose: string
          source_id: string
          source_kind: string
          student_id: string
          updated_at?: string
          visual_degree?: string
        }
        Update: {
          annotations?: NonNullable<Json>
          coach_id?: string
          coach_note?: string | null
          created_at?: string
          id?: string
          pose?: string
          source_id?: string
          source_kind?: string
          student_id?: string
          updated_at?: string
          visual_degree?: string
        }
        Relationships: []
      }
      coach_plans: {
        Row: {
          base_calories: number | null
          base_carbs_g: number | null
          base_fat_g: number | null
          base_protein_g: number | null
          calories: number
          carbs_g: number
          coach_id: string
          created_at: string
          diet_strategy_json: Json | null
          fat_g: number
          goal: string
          id: string
          notes: string | null
          protein_g: number
          student_id: string
          updated_at: string
          water_l: number
          workout_periodization_json: Json | null
        }
        ComputedFields: never
        Insert: {
          base_calories?: number | null
          base_carbs_g?: number | null
          base_fat_g?: number | null
          base_protein_g?: number | null
          calories?: number
          carbs_g?: number
          coach_id: string
          created_at?: string
          diet_strategy_json?: Json | null
          fat_g?: number
          goal?: string
          id?: string
          notes?: string | null
          protein_g?: number
          student_id: string
          updated_at?: string
          water_l?: number
          workout_periodization_json?: Json | null
        }
        Update: {
          base_calories?: number | null
          base_carbs_g?: number | null
          base_fat_g?: number | null
          base_protein_g?: number | null
          calories?: number
          carbs_g?: number
          coach_id?: string
          created_at?: string
          diet_strategy_json?: Json | null
          fat_g?: number
          goal?: string
          id?: string
          notes?: string | null
          protein_g?: number
          student_id?: string
          updated_at?: string
          water_l?: number
          workout_periodization_json?: Json | null
        }
        Relationships: []
      }
      coach_student_notes: {
        Row: {
          coach_id: string
          notes: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          notes: string
          student_id: string
          updated_at?: string
        }
        Update: {
          coach_id?: string
          notes?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      coach_students: {
        Row: {
          access_granted_until: string | null
          coach_id: string
          created_at: string
          critical_days: number | null
          deactivated_at: string | null
          deactivated_by: string | null
          ended_at: string | null
          exempt_reason: string | null
          feedback_handled_at: string | null
          feedback_interval_days: number | null
          feedback_snoozed_until: string | null
          id: string
          is_exempt: boolean
          last_protocol_email_at: string | null
          notes: string | null
          paused_at: string | null
          paused_reason: string | null
          sort_order: number | null
          status: string
          student_id: string
          updated_at: string
          warning_days: number | null
        }
        ComputedFields: never
        Insert: {
          access_granted_until?: string | null
          coach_id: string
          created_at?: string
          critical_days?: number | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          ended_at?: string | null
          exempt_reason?: string | null
          feedback_handled_at?: string | null
          feedback_interval_days?: number | null
          feedback_snoozed_until?: string | null
          id?: string
          is_exempt?: boolean
          last_protocol_email_at?: string | null
          notes?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          sort_order?: number | null
          status?: string
          student_id: string
          updated_at?: string
          warning_days?: number | null
        }
        Update: {
          access_granted_until?: string | null
          coach_id?: string
          created_at?: string
          critical_days?: number | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          ended_at?: string | null
          exempt_reason?: string | null
          feedback_handled_at?: string | null
          feedback_interval_days?: number | null
          feedback_snoozed_until?: string | null
          id?: string
          is_exempt?: boolean
          last_protocol_email_at?: string | null
          notes?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          sort_order?: number | null
          status?: string
          student_id?: string
          updated_at?: string
          warning_days?: number | null
        }
        Relationships: []
      }
      commission_periods: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          paid_at: string | null
          paid_by: string | null
          partner_id: string
          period_end: string
          period_start: string
          total_amount_cents: number
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          id?: string
          paid_at?: string | null
          paid_by?: string | null
          partner_id: string
          period_end: string
          period_start: string
          total_amount_cents?: number
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          paid_at?: string | null
          paid_by?: string | null
          partner_id?: string
          period_end?: string
          period_start?: string
          total_amount_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "commission_periods_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partner_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      consent_records: {
        Row: {
          accepted_at: string
          guardian_name: string | null
          id: string
          kind: string
          text_shown: string
          user_agent: string | null
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          guardian_name?: string | null
          id?: string
          kind?: string
          text_shown: string
          user_agent?: string | null
          user_id: string
          version: string
        }
        Update: {
          accepted_at?: string
          guardian_name?: string | null
          id?: string
          kind?: string
          text_shown?: string
          user_agent?: string | null
          user_id?: string
          version?: string
        }
        Relationships: []
      }
      contract_acceptances: {
        Row: {
          accepted_at: string
          coach_id: string | null
          cpf: string
          discount_note: string | null
          duration_months: number | null
          final_price_cents: number | null
          guardian_cpf: string | null
          guardian_name: string | null
          id: string
          list_price_cents: number | null
          plan_name: string | null
          plan_slug: string | null
          stage: string
          student_id: string | null
          text_shown: string
          user_agent: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          coach_id?: string | null
          cpf: string
          discount_note?: string | null
          duration_months?: number | null
          final_price_cents?: number | null
          guardian_cpf?: string | null
          guardian_name?: string | null
          id?: string
          list_price_cents?: number | null
          plan_name?: string | null
          plan_slug?: string | null
          stage?: string
          student_id?: string | null
          text_shown: string
          user_agent?: string | null
          version: string
        }
        Update: {
          accepted_at?: string
          coach_id?: string | null
          cpf?: string
          discount_note?: string | null
          duration_months?: number | null
          final_price_cents?: number | null
          guardian_cpf?: string | null
          guardian_name?: string | null
          id?: string
          list_price_cents?: number | null
          plan_name?: string | null
          plan_slug?: string | null
          stage?: string
          student_id?: string | null
          text_shown?: string
          user_agent?: string | null
          version?: string
        }
        Relationships: []
      }
      daily_alerts: {
        Row: {
          created_at: string
          frequency: string
          id: string
          is_active: boolean | null
          message: string
          read_at: string | null
          student_id: string
          target_date: string | null
          trainer_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          frequency?: string
          id?: string
          is_active?: boolean | null
          message: string
          read_at?: string | null
          student_id: string
          target_date?: string | null
          trainer_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          frequency?: string
          id?: string
          is_active?: boolean | null
          message?: string
          read_at?: string | null
          student_id?: string
          target_date?: string | null
          trainer_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      daily_logs: {
        Row: {
          created_at: string
          diet_ok: boolean
          id: string
          log_date: string
          notes: string | null
          student_id: string
          updated_at: string
          water_ok: boolean
          workout_ok: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          diet_ok?: boolean
          id?: string
          log_date?: string
          notes?: string | null
          student_id: string
          updated_at?: string
          water_ok?: boolean
          workout_ok?: boolean
        }
        Update: {
          created_at?: string
          diet_ok?: boolean
          id?: string
          log_date?: string
          notes?: string | null
          student_id?: string
          updated_at?: string
          water_ok?: boolean
          workout_ok?: boolean
        }
        Relationships: []
      }
      diet_block_versions: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          template_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "diet_block_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_progress: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          date: string
          id: string
          meal_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          date?: string
          id?: string
          meal_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          date?: string
          id?: string
          meal_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      exercise_library: {
        Row: {
          aliases: string[]
          classification_source: string
          created_at: string
          display_name: string | null
          exercise_key: string
          file_name: string | null
          movement_pattern: string | null
          primary_muscle_group: string | null
          secondary_muscle_groups: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          classification_source?: string
          created_at?: string
          display_name?: string | null
          exercise_key: string
          file_name?: string | null
          movement_pattern?: string | null
          primary_muscle_group?: string | null
          secondary_muscle_groups?: string[]
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          classification_source?: string
          created_at?: string
          display_name?: string | null
          exercise_key?: string
          file_name?: string | null
          movement_pattern?: string | null
          primary_muscle_group?: string | null
          secondary_muscle_groups?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      guidelines_block_versions: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          template_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "guidelines_block_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_checkins: {
        Row: {
          checked: boolean
          date: string
          meal_index: number
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checked?: boolean
          date: string
          meal_index: number
          student_id: string
          updated_at?: string
        }
        Update: {
          checked?: boolean
          date?: string
          meal_index?: number
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_templates: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          kind: string
          meal_data: NonNullable<Json>
          name: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          id?: string
          kind?: string
          meal_data: NonNullable<Json>
          name: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          kind?: string
          meal_data?: NonNullable<Json>
          name?: string
        }
        Relationships: []
      }
      mobility_templates: {
        Row: {
          coach_id: string
          created_at: string
          exercises: NonNullable<Json>
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          exercises?: NonNullable<Json>
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          exercises?: NonNullable<Json>
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      partner_attributions: {
        Row: {
          access_code: string | null
          attributed_at: string
          attributed_by: string | null
          coach_id: string
          locked: boolean
          partner_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          access_code?: string | null
          attributed_at?: string
          attributed_by?: string | null
          coach_id: string
          locked?: boolean
          partner_id: string
          student_id: string
        }
        Update: {
          access_code?: string | null
          attributed_at?: string
          attributed_by?: string | null
          coach_id?: string
          locked?: boolean
          partner_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_attributions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partner_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      partner_commissions: {
        Row: {
          coach_id: string
          commission_amount_cents: number
          commission_rate_bp: number
          created_at: string
          eligible: boolean
          gross_amount_cents: number
          id: string
          paid_at: string | null
          partner_id: string
          period_id: string | null
          status: string
          student_id: string | null
          subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          commission_amount_cents: number
          commission_rate_bp: number
          created_at?: string
          eligible?: boolean
          gross_amount_cents: number
          id?: string
          paid_at?: string | null
          partner_id: string
          period_id?: string | null
          status?: string
          student_id?: string | null
          subscription_id?: string | null
        }
        Update: {
          coach_id?: string
          commission_amount_cents?: number
          commission_rate_bp?: number
          created_at?: string
          eligible?: boolean
          gross_amount_cents?: number
          id?: string
          paid_at?: string | null
          partner_id?: string
          period_id?: string | null
          status?: string
          student_id?: string | null
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_commissions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partner_profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "partner_commissions_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "commission_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_commissions_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "student_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_profiles: {
        Row: {
          activated_at: string
          activated_by_admin: string | null
          coach_id: string
          commission_rate_bp: number
          created_at: string
          deactivated_at: string | null
          pix_holder_name: string | null
          pix_key: string | null
          pix_type: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          activated_by_admin?: string | null
          coach_id: string
          commission_rate_bp?: number
          created_at?: string
          deactivated_at?: string | null
          pix_holder_name?: string | null
          pix_key?: string | null
          pix_type?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activated_at?: string
          activated_by_admin?: string | null
          coach_id?: string
          commission_rate_bp?: number
          created_at?: string
          deactivated_at?: string | null
          pix_holder_name?: string | null
          pix_key?: string | null
          pix_type?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      performance_logs: {
        Row: {
          created_at: string
          daily_score: number | null
          date: string
          diet_score: number | null
          id: string
          is_anonymous: boolean | null
          meals_completed: number
          rest_day_score: number | null
          sleep_score: number | null
          total_meals: number
          total_workouts: number
          updates_score: number | null
          user_id: string
          water_score: number | null
          workout_score: number | null
          workouts_completed: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_score?: number | null
          date?: string
          diet_score?: number | null
          id?: string
          is_anonymous?: boolean | null
          meals_completed?: number
          rest_day_score?: number | null
          sleep_score?: number | null
          total_meals?: number
          total_workouts?: number
          updates_score?: number | null
          user_id: string
          water_score?: number | null
          workout_score?: number | null
          workouts_completed?: number
        }
        Update: {
          created_at?: string
          daily_score?: number | null
          date?: string
          diet_score?: number | null
          id?: string
          is_anonymous?: boolean | null
          meals_completed?: number
          rest_day_score?: number | null
          sleep_score?: number | null
          total_meals?: number
          total_workouts?: number
          updates_score?: number | null
          user_id?: string
          water_score?: number | null
          workout_score?: number | null
          workouts_completed?: number
        }
        Relationships: []
      }
      periodization_block_versions: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          template_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "periodization_block_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_billing_charges: {
        Row: {
          amount: number
          coach_id: string
          created_at: string
          id: string
          notes: string | null
          paid_at: string | null
          period: string
          status: string
          student_count: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          coach_id: string
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period: string
          status?: string
          student_count?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          coach_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period?: string
          status?: string
          student_count?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      posture_assessments: {
        Row: {
          assessed_at: string
          coach_id: string
          complaint: string | null
          created_at: string
          decision: NonNullable<Json>
          functional_tests: NonNullable<Json>
          id: string
          intervention: string | null
          muscle_sensation: string | null
          notes: string | null
          pain_better_with: string | null
          pain_location: string | null
          pain_score: number | null
          pain_worse_with: string | null
          photo_paths: NonNullable<Json>
          post_intervention_response: string | null
          progression_criterion: string | null
          progression_level: number | null
          red_flags: NonNullable<Json>
          referral_recommended: boolean
          relevant_history: string | null
          static_observations: NonNullable<Json>
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessed_at?: string
          coach_id: string
          complaint?: string | null
          created_at?: string
          decision?: NonNullable<Json>
          functional_tests?: NonNullable<Json>
          id?: string
          intervention?: string | null
          muscle_sensation?: string | null
          notes?: string | null
          pain_better_with?: string | null
          pain_location?: string | null
          pain_score?: number | null
          pain_worse_with?: string | null
          photo_paths?: NonNullable<Json>
          post_intervention_response?: string | null
          progression_criterion?: string | null
          progression_level?: number | null
          red_flags?: NonNullable<Json>
          referral_recommended?: boolean
          relevant_history?: string | null
          static_observations?: NonNullable<Json>
          student_id: string
          updated_at?: string
        }
        Update: {
          assessed_at?: string
          coach_id?: string
          complaint?: string | null
          created_at?: string
          decision?: NonNullable<Json>
          functional_tests?: NonNullable<Json>
          id?: string
          intervention?: string | null
          muscle_sensation?: string | null
          notes?: string | null
          pain_better_with?: string | null
          pain_location?: string | null
          pain_score?: number | null
          pain_worse_with?: string | null
          photo_paths?: NonNullable<Json>
          post_intervention_response?: string | null
          progression_criterion?: string | null
          progression_level?: number | null
          red_flags?: NonNullable<Json>
          referral_recommended?: boolean
          relevant_history?: string | null
          static_observations?: NonNullable<Json>
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      posture_quick_checks: {
        Row: {
          coach_id: string
          created_at: string
          findings: NonNullable<Json>
          id: string
          note: string | null
          source_date: string
          source_id: string
          source_kind: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id?: string
          created_at?: string
          findings?: NonNullable<Json>
          id?: string
          note?: string | null
          source_date: string
          source_id: string
          source_kind: string
          student_id: string
          updated_at?: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          findings?: NonNullable<Json>
          id?: string
          note?: string | null
          source_date?: string
          source_id?: string
          source_kind?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      prescription_profile: {
        Row: {
          coach_id: string
          created_at: string
          dominances: string[]
          id: string
          limitations: string | null
          muscle_priorities: NonNullable<Json>
          sources: NonNullable<Json>
          student_id: string
          updated_at: string
          updated_by: string | null
          visual_observations: string | null
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          dominances?: string[]
          id?: string
          limitations?: string | null
          muscle_priorities?: NonNullable<Json>
          sources?: NonNullable<Json>
          student_id: string
          updated_at?: string
          updated_by?: string | null
          visual_observations?: string | null
        }
        Update: {
          coach_id?: string
          created_at?: string
          dominances?: string[]
          id?: string
          limitations?: string | null
          muscle_priorities?: NonNullable<Json>
          sources?: NonNullable<Json>
          student_id?: string
          updated_at?: string
          updated_by?: string | null
          visual_observations?: string | null
        }
        Relationships: []
      }
      prescription_profile_versions: {
        Row: {
          changed_by: string | null
          coach_id: string
          created_at: string
          dominances: string[]
          id: string
          limitations: string | null
          muscle_priorities: NonNullable<Json>
          profile_id: string
          snapshot_at: string
          sources: NonNullable<Json>
          student_id: string
          version: number
          visual_observations: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          coach_id: string
          created_at?: string
          dominances?: string[]
          id?: string
          limitations?: string | null
          muscle_priorities?: NonNullable<Json>
          profile_id: string
          snapshot_at?: string
          sources?: NonNullable<Json>
          student_id: string
          version: number
          visual_observations?: string | null
        }
        Update: {
          changed_by?: string | null
          coach_id?: string
          created_at?: string
          dominances?: string[]
          id?: string
          limitations?: string | null
          muscle_priorities?: NonNullable<Json>
          profile_id?: string
          snapshot_at?: string
          sources?: NonNullable<Json>
          student_id?: string
          version?: number
          visual_observations?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          billing_alert_days: number | null
          blocked_until: string | null
          created_at: string
          cref: string | null
          email: string | null
          feedback_interval_days: number
          full_name: string | null
          id: string
          infinitepay_handle: string | null
          invite_code: string | null
          notification_email: string | null
          onboarding_seen_at: string | null
          pix_city: string | null
          pix_holder_name: string | null
          pix_key: string | null
          support_whatsapp: string | null
          team_name: string | null
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          billing_alert_days?: number | null
          blocked_until?: string | null
          created_at?: string
          cref?: string | null
          email?: string | null
          feedback_interval_days?: number
          full_name?: string | null
          id?: string
          infinitepay_handle?: string | null
          invite_code?: string | null
          notification_email?: string | null
          onboarding_seen_at?: string | null
          pix_city?: string | null
          pix_holder_name?: string | null
          pix_key?: string | null
          support_whatsapp?: string | null
          team_name?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_alert_days?: number | null
          blocked_until?: string | null
          created_at?: string
          cref?: string | null
          email?: string | null
          feedback_interval_days?: number
          full_name?: string | null
          id?: string
          infinitepay_handle?: string | null
          invite_code?: string | null
          notification_email?: string | null
          onboarding_seen_at?: string | null
          pix_city?: string | null
          pix_holder_name?: string | null
          pix_key?: string | null
          support_whatsapp?: string | null
          team_name?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      protocol_change_events: {
        Row: {
          changes: NonNullable<Json>
          coach_id: string
          created_at: string
          id: string
          protocol_id: string
          seen_at: string | null
          seen_item_indexes: NonNullable<Json>
          student_id: string
        }
        ComputedFields: never
        Insert: {
          changes?: NonNullable<Json>
          coach_id: string
          created_at?: string
          id?: string
          protocol_id: string
          seen_at?: string | null
          seen_item_indexes?: NonNullable<Json>
          student_id: string
        }
        Update: {
          changes?: NonNullable<Json>
          coach_id?: string
          created_at?: string
          id?: string
          protocol_id?: string
          seen_at?: string | null
          seen_item_indexes?: NonNullable<Json>
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "protocol_change_events_protocol_id_fkey"
            columns: ["protocol_id"]
            isOneToOne: false
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      protocol_drafts: {
        Row: {
          base_revision: number
          coach_id: string
          created_at: string
          payload: NonNullable<Json>
          protocol_id: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_revision?: number
          coach_id: string
          created_at?: string
          payload: NonNullable<Json>
          protocol_id: string
          student_id: string
          updated_at?: string
        }
        Update: {
          base_revision?: number
          coach_id?: string
          created_at?: string
          payload?: NonNullable<Json>
          protocol_id?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "protocol_drafts_protocol_id_fkey"
            columns: ["protocol_id"]
            isOneToOne: true
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      protocol_import_logs: {
        Row: {
          anomalies_count: number
          coach_id: string
          created_at: string
          file_name: string
          id: string
          resolved_items: NonNullable<Json>
          status: string
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          anomalies_count?: number
          coach_id: string
          created_at?: string
          file_name: string
          id?: string
          resolved_items?: NonNullable<Json>
          status: string
          student_id?: string | null
        }
        Update: {
          anomalies_count?: number
          coach_id?: string
          created_at?: string
          file_name?: string
          id?: string
          resolved_items?: NonNullable<Json>
          status?: string
          student_id?: string | null
        }
        Relationships: []
      }
      protocol_new_drafts: {
        Row: {
          coach_id: string
          created_at: string
          name: string | null
          payload: NonNullable<Json>
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          name?: string | null
          payload: NonNullable<Json>
          student_id: string
          updated_at?: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          name?: string | null
          payload?: NonNullable<Json>
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      protocol_versions: {
        Row: {
          active: boolean | null
          changed_by: string | null
          coach_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          protocol_id: string
          protocol_name: string | null
          revision: number | null
          student_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          changed_by?: string | null
          coach_id: string
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          protocol_id: string
          protocol_name?: string | null
          revision?: number | null
          student_id: string
          version: number
        }
        Update: {
          active?: boolean | null
          changed_by?: string | null
          coach_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          protocol_id?: string
          protocol_name?: string | null
          revision?: number | null
          student_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "protocol_versions_protocol_id_fkey"
            columns: ["protocol_id"]
            isOneToOne: false
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      protocols: {
        Row: {
          active: boolean | null
          coach_id: string | null
          created_at: string
          draft_payload: Json | null
          id: string
          is_template: boolean | null
          name: string
          payload: NonNullable<Json>
          revision: number
          student_first_viewed_at: string | null
          student_id: string | null
          template_division: string | null
          template_kind: string
          template_profile: string | null
          template_source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          coach_id?: string | null
          created_at?: string
          draft_payload?: Json | null
          id?: string
          is_template?: boolean | null
          name: string
          payload?: NonNullable<Json>
          revision?: number
          student_first_viewed_at?: string | null
          student_id?: string | null
          template_division?: string | null
          template_kind?: string
          template_profile?: string | null
          template_source?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean | null
          coach_id?: string | null
          created_at?: string
          draft_payload?: Json | null
          id?: string
          is_template?: boolean | null
          name?: string
          payload?: NonNullable<Json>
          revision?: number
          student_first_viewed_at?: string | null
          student_id?: string | null
          template_division?: string | null
          template_kind?: string
          template_profile?: string | null
          template_source?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "protocols_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      rate_limit_hits: {
        Row: {
          bucket: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      shopping_sessions: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          items_completed: number
          items_total: number
          period_days: number
          protocol_id: string | null
          streak: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          items_completed?: number
          items_total?: number
          period_days?: number
          protocol_id?: string | null
          streak?: number
          user_id: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          items_completed?: number
          items_total?: number
          period_days?: number
          protocol_id?: string | null
          streak?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_sessions_protocol_id_fkey"
            columns: ["protocol_id"]
            isOneToOne: false
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      skinfold_measurements: {
        Row: {
          abdominal: number | null
          biceps: number | null
          body_fat_percentage: number | null
          calf: number | null
          chest: number | null
          created_at: string
          id: string
          measurement_date: string
          midaxillary: number | null
          protocol_used: string | null
          subscapular: number | null
          suprailiac: number | null
          thigh: number | null
          triceps: number | null
          user_id: string
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          abdominal?: number | null
          biceps?: number | null
          body_fat_percentage?: number | null
          calf?: number | null
          chest?: number | null
          created_at?: string
          id?: string
          measurement_date?: string
          midaxillary?: number | null
          protocol_used?: string | null
          subscapular?: number | null
          suprailiac?: number | null
          thigh?: number | null
          triceps?: number | null
          user_id: string
          weight?: number | null
        }
        Update: {
          abdominal?: number | null
          biceps?: number | null
          body_fat_percentage?: number | null
          calf?: number | null
          chest?: number | null
          created_at?: string
          id?: string
          measurement_date?: string
          midaxillary?: number | null
          protocol_used?: string | null
          subscapular?: number | null
          suprailiac?: number | null
          thigh?: number | null
          triceps?: number | null
          user_id?: string
          weight?: number | null
        }
        Relationships: []
      }
      student_activity_sessions: {
        Row: {
          area: string
          created_at: string
          duration_seconds: number
          ended_at: string
          id: string
          is_app_open: boolean
          route: string | null
          started_at: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          area: string
          created_at?: string
          duration_seconds?: number
          ended_at?: string
          id?: string
          is_app_open?: boolean
          route?: string | null
          started_at?: string
          student_id: string
        }
        Update: {
          area?: string
          created_at?: string
          duration_seconds?: number
          ended_at?: string
          id?: string
          is_app_open?: boolean
          route?: string | null
          started_at?: string
          student_id?: string
        }
        Relationships: []
      }
      student_daily_nudge: {
        Row: {
          generated_at: string
          id: string
          message: string
          nudge_date: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          generated_at?: string
          id?: string
          message: string
          nudge_date: string
          student_id: string
        }
        Update: {
          generated_at?: string
          id?: string
          message?: string
          nudge_date?: string
          student_id?: string
        }
        Relationships: []
      }
      student_dismissed_alerts: {
        Row: {
          alert_id: string
          dismissed_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_id: string
          dismissed_at?: string
          id?: string
          user_id: string
        }
        Update: {
          alert_id?: string
          dismissed_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      student_plan_catalog: {
        Row: {
          benefits: string[]
          coach_id: string | null
          created_at: string
          description: string | null
          duration_months: number
          id: string
          is_active: boolean
          kind: string
          name: string
          partner_commission: boolean
          partner_discount_bp: number
          price_cents: number
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          benefits?: string[]
          coach_id?: string | null
          created_at?: string
          description?: string | null
          duration_months: number
          id?: string
          is_active?: boolean
          kind?: string
          name: string
          partner_commission?: boolean
          partner_discount_bp?: number
          price_cents: number
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          benefits?: string[]
          coach_id?: string | null
          created_at?: string
          description?: string | null
          duration_months?: number
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          partner_commission?: boolean
          partner_discount_bp?: number
          price_cents?: number
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      student_profiles: {
        Row: {
          avatar_url: string | null
          birth_date: string | null
          created_at: string
          full_name: string
          gender: string
          height: number | null
          id: string
          onboarding_completed: boolean
          onboarding_completed_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          full_name: string
          gender: string
          height?: number | null
          id?: string
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          full_name?: string
          gender?: string
          height?: number | null
          id?: string
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_subscriptions: {
        Row: {
          coach_id: string
          created_at: string
          current_charge_id: string | null
          cycle_months: number
          ends_on: string | null
          external_subscription_id: string | null
          external_transaction_id: string | null
          id: string
          next_due_date: string | null
          payment_method: string | null
          payment_source: string | null
          plan_kind: string
          plan_name: string
          plan_slug: string
          price_cents: number
          provider: string | null
          started_on: string
          status: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          current_charge_id?: string | null
          cycle_months: number
          ends_on?: string | null
          external_subscription_id?: string | null
          external_transaction_id?: string | null
          id?: string
          next_due_date?: string | null
          payment_method?: string | null
          payment_source?: string | null
          plan_kind?: string
          plan_name: string
          plan_slug: string
          price_cents: number
          provider?: string | null
          started_on?: string
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          current_charge_id?: string | null
          cycle_months?: number
          ends_on?: string | null
          external_subscription_id?: string | null
          external_transaction_id?: string | null
          id?: string
          next_due_date?: string | null
          payment_method?: string | null
          payment_source?: string | null
          plan_kind?: string
          plan_name?: string
          plan_slug?: string
          price_cents?: number
          provider?: string | null
          started_on?: string
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          plan_type: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_type: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_type?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      workout_block_versions: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          template_id: string
          version: number
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          template_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_block_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "protocols"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_exercise_feel: {
        Row: {
          created_at: string
          exercise_key: string
          exercise_name: string
          felt: string
          id: string
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_key: string
          exercise_name: string
          felt: string
          id?: string
          session_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          exercise_key?: string
          exercise_name?: string
          felt?: string
          id?: string
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercise_feel_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_progress: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          id: string
          session_id: string | null
          updated_at: string
          user_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id: string
          workout_id: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_progress_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sessions: {
        Row: {
          block_number: number
          coach_id: string | null
          created_at: string
          ended_at: string | null
          general_feeling: number | null
          id: string
          is_deload_week: boolean
          notes: string | null
          periodization_key: string | null
          periodization_week: number | null
          plan_id: string | null
          sleep_quality: number | null
          started_at: string
          updated_at: string
          user_id: string
          workout_key: string
          workout_label: string | null
        }
        ComputedFields: never
        Insert: {
          block_number?: number
          coach_id?: string | null
          created_at?: string
          ended_at?: string | null
          general_feeling?: number | null
          id?: string
          is_deload_week?: boolean
          notes?: string | null
          periodization_key?: string | null
          periodization_week?: number | null
          plan_id?: string | null
          sleep_quality?: number | null
          started_at?: string
          updated_at?: string
          user_id: string
          workout_key: string
          workout_label?: string | null
        }
        Update: {
          block_number?: number
          coach_id?: string | null
          created_at?: string
          ended_at?: string | null
          general_feeling?: number | null
          id?: string
          is_deload_week?: boolean
          notes?: string | null
          periodization_key?: string | null
          periodization_week?: number | null
          plan_id?: string | null
          sleep_quality?: number | null
          started_at?: string
          updated_at?: string
          user_id?: string
          workout_key?: string
          workout_label?: string | null
        }
        Relationships: []
      }
      workout_sets: {
        Row: {
          completed: boolean
          created_at: string
          executed_at: string
          exercise_key: string
          exercise_name: string
          id: string
          muscle_group: string | null
          notes: string | null
          perceived_effort: number | null
          periodization_key: string | null
          periodization_week: number | null
          reps: number | null
          reps_target_max: number | null
          reps_target_min: number | null
          session_id: string
          set_number: number
          skipped: boolean
          swapped_from_name: string | null
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          executed_at?: string
          exercise_key: string
          exercise_name: string
          id?: string
          muscle_group?: string | null
          notes?: string | null
          perceived_effort?: number | null
          periodization_key?: string | null
          periodization_week?: number | null
          reps?: number | null
          reps_target_max?: number | null
          reps_target_min?: number | null
          session_id: string
          set_number: number
          skipped?: boolean
          swapped_from_name?: string | null
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          completed?: boolean
          created_at?: string
          executed_at?: string
          exercise_key?: string
          exercise_name?: string
          id?: string
          muscle_group?: string | null
          notes?: string | null
          perceived_effort?: number | null
          periodization_key?: string | null
          periodization_week?: number | null
          reps?: number | null
          reps_target_max?: number | null
          reps_target_min?: number | null
          session_id?: string
          set_number?: number
          skipped?: boolean
          swapped_from_name?: string | null
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_template_versions: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          scope: string
          template_id: string
          treinos: NonNullable<Json>
          updated_by: string | null
          updated_by_name: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          scope?: string
          template_id: string
          treinos?: NonNullable<Json>
          updated_by?: string | null
          updated_by_name?: string | null
          version: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          scope?: string
          template_id?: string
          treinos?: NonNullable<Json>
          updated_by?: string | null
          updated_by_name?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_template_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_templates: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          level: string
          name: string
          treinos: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          level?: string
          name: string
          treinos?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          level?: string
          name?: string
          treinos?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      coach_priority_queue: {
        Row: {
          coach_id: string | null
          context: Json | null
          message: string | null
          reference_at: string | null
          severity: string | null
          source: string | null
          source_id: string | null
          student_id: string | null
          suggested_action: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      student_alert_view: {
        Row: {
          alert_level: string | null
          full_name: string | null
          last_meal_at: string | null
          last_workout_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          alert_level?: never
          full_name?: string | null
          last_meal_at?: never
          last_workout_at?: never
          user_id?: string | null
        }
        Update: {
          alert_level?: never
          full_name?: string | null
          last_meal_at?: never
          last_workout_at?: never
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      apply_paid_charge: { Args: { p_finance_id: string }; Returns: Json }
      cancel_partner_commission: {
        Args: { p_commission_id: string }
        Returns: boolean
      }
      check_rate_limit: {
        Args: { _bucket: string; _max_hits: number; _window_seconds: number }
        Returns: boolean
      }
      classify_exercise_library_entry: {
        Args: {
          p_display_name: string
          p_exercise_key: string
          p_primary_group: string
          p_secondary_groups: string[]
          p_source: string
        }
        Returns: undefined
      }
      coach_access_expired: { Args: { _student: string }; Returns: boolean }
      coach_access_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          state: Json
          student_id: string
        }[]
      }
      coach_can_see_student: { Args: { _student: string }; Returns: boolean }
      coach_settle_charge: {
        Args: { p_finance_id: string; p_method: string }
        Returns: Json
      }
      confirm_exercise_substitution: {
        Args: { p_source_key: string; p_substitute_key: string }
        Returns: undefined
      }
      contract_party_for_student: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      create_plan_charge: {
        Args: {
          p_due_date?: string
          p_plan_slug: string
          p_provider?: string
          p_source?: string
          p_student: string
        }
        Returns: string
      }
      derive_partner_coach: { Args: { p_partner_id: string }; Returns: string }
      get_checkin_streak: { Args: { p_student_id: string }; Returns: number }
      get_coach_by_invite_code: {
        Args: { p_code: string }
        Returns: {
          coach_id: string
          coach_name: string
          notification_email: string
        }[]
      }
      get_my_coach_access_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          coach_blocked: boolean
          coach_id: string
        }[]
      }
      get_my_coach_public_info: {
        Args: Record<PropertyKey, never>
        Returns: {
          coach_id: string
          cref: string
          full_name: string
          team_name: string
        }[]
      }
      get_partner_referrals: {
        Args: { p_partner_id: string }
        Returns: {
          access_code: string
          attributed_at: string
          commission_amount_cents: number
          commission_status: string
          stage: string
          student_name: string
        }[]
      }
      get_pending_announcements: {
        Args: { p_audience?: string }
        Returns: {
          ask_feedback: boolean
          audience: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean
          published_at: string
          slides: NonNullable<Json>
          slug: string
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "app_announcements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_student_engagement: { Args: { p_student_id: string }; Returns: Json }
      get_student_hub_context: { Args: { p_student_id: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_coach_of: { Args: { p_student_id: string }; Returns: boolean }
      is_my_active_coach: { Args: { _coach: string }; Returns: boolean }
      is_privileged_request: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_student_of_coach: { Args: { _coach: string }; Returns: boolean }
      lgpd_delete_student_rows: { Args: { p_student: string }; Returns: Json }
      mark_daily_alert_read: {
        Args: { p_alert_id: string }
        Returns: undefined
      }
      mark_protocol_viewed: {
        Args: { p_protocol_id: string }
        Returns: undefined
      }
      my_access_blocked: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_access_status: { Args: Record<PropertyKey, never>; Returns: Json }
      my_plan_quotes: { Args: Record<PropertyKey, never>; Returns: Json }
      plan_quote: {
        Args: { p_plan_slug: string; p_student: string }
        Returns: Json
      }
      refresh_coach_ai_profile: {
        Args: { p_coach_id?: string }
        Returns: undefined
      }
      resolve_access_code: {
        Args: { p_code: string }
        Returns: {
          coach_id: string
          code: string
          expires_at: string
          id: string
          kind: string
          partner_commission_bp: number
          partner_id: string
          status: string
        }[]
      }
      restore_billing_alert: {
        Args: { p_finance_id: string }
        Returns: undefined
      }
      revoke_access_code: { Args: { p_code_id: string }; Returns: undefined }
      save_diet_block_template: {
        Args: {
          p_coach_id: string
          p_name: string
          p_payload: Json
          p_template_id: string
        }
        Returns: string
      }
      save_guidelines_block_template: {
        Args: {
          p_coach_id: string
          p_name: string
          p_payload: Json
          p_template_id: string
        }
        Returns: string
      }
      save_periodization_block_template: {
        Args: {
          p_coach_id: string
          p_name: string
          p_payload: Json
          p_template_id: string
        }
        Returns: string
      }
      save_protocol_with_plan: {
        Args: {
          p_active: boolean
          p_as_draft: boolean
          p_calories: number
          p_carbs: number
          p_coach_id: string
          p_expected_revision?: number
          p_fat: number
          p_goal: string
          p_name: string
          p_payload: Json
          p_protein: number
          p_protocol_id: string
          p_student_id: string
          p_water: number
        }
        Returns: {
          protocol_id: string
          revision: number
        }[]
      }
      save_workout_block_template: {
        Args: {
          p_coach_id: string
          p_name: string
          p_payload: Json
          p_template_id: string
        }
        Returns: string
      }
      set_busy_week_mode: { Args: { p_on: boolean }; Returns: boolean }
      set_partner_commission: {
        Args: { p_partner_id: string; p_rate_bp: number }
        Returns: undefined
      }
      set_partner_pix: {
        Args: {
          p_holder_name: string
          p_partner_id: string
          p_pix_key: string
          p_pix_type: string
        }
        Returns: undefined
      }
      set_plan_order: { Args: { p_plan_ids: string[] }; Returns: undefined }
      set_student_order: {
        Args: { p_student_ids: string[] }
        Returns: undefined
      }
      set_student_paused: {
        Args: { p_paused: boolean; p_reason?: string; p_student_id: string }
        Returns: string
      }
      sp_today: { Args: Record<PropertyKey, never>; Returns: string }
      start_deferred_periods: {
        Args: { p_student: string }
        Returns: undefined
      }
      student_access_state: { Args: { p_student: string }; Returns: Json }
      student_ai_paused: { Args: { p_student: string }; Returns: boolean }
      student_alerts_muted: {
        Args: { p_coach: string; p_student: string }
        Returns: boolean
      }
      unaccent: { Args: { "": string }; Returns: string }
    }
    Enums: {
      app_role: "admin" | "user" | "coach"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "coach"],
    },
  },
} as const
