// Sinh bởi npm run gen:api. Không sửa tay.
export interface paths {
    "/auth/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Register */
        post: operations["register_auth_register_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Verify */
        post: operations["verify_auth_verify_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Login */
        post: operations["login_auth_login_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Logout */
        post: operations["logout_auth_logout_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sources": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Sources */
        get: operations["list_sources_sources_get"];
        put?: never;
        /** Upload */
        post: operations["upload_sources_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sources/url": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * From Url
         * @description Tải một trang web hoặc PDF từ link người học dán, lưu thành nguồn rồi đọc như file tải lên.
         *     Bộ tải kiểm tra địa chỉ ở mỗi lần chuyển hướng và giới hạn thời gian, dung lượng (app/fetcher.py).
         */
        post: operations["from_url_sources_url_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sources/{source_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Source */
        get: operations["get_source_sources__source_id__get"];
        put?: never;
        post?: never;
        /**
         * Delete Source
         * @description Loại một nguồn: xóa file gốc, đoạn, kết quả phân tích, bài học và bước lộ trình dùng nó. Lộ trình có bước
         *     bị mất được báo là cũ để người học dựng lại.
         */
        delete: operations["delete_source_sources__source_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sources/{source_id}/reprocess": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reprocess */
        post: operations["reprocess_sources__source_id__reprocess_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sources/{source_id}/file": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get File */
        get: operations["get_file_sources__source_id__file_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sources/{source_id}/chunks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Chunks */
        get: operations["get_chunks_sources__source_id__chunks_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chunks/{chunk_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Chunk */
        get: operations["get_chunk_chunks__chunk_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chunks/{chunk_id}/analysis": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Analysis
         * @description Lần phân tích gần nhất của đoạn: từng khái niệm kèm câu trích làm căn cứ và vị trí của câu trong đoạn.
         */
        get: operations["get_analysis_chunks__chunk_id__analysis_get"];
        put?: never;
        /**
         * Request Analysis
         * @description Yêu cầu trích khái niệm của một đoạn. Kết quả đã có cho cùng nội dung, model và lời nhắc được trả ngay, không gọi model.
         */
        post: operations["request_analysis_chunks__chunk_id__analysis_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Concepts
         * @description Khái niệm đã gộp tên đồng nghĩa và cạnh tiên quyết A → B (A học trước B) kèm độ tin cậy, từ các đoạn đã phân tích.
         */
        get: operations["get_concepts_concepts_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/llm/usage": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Usage
         * @description Token đã dùng theo từng lượt gọi model, lấy từ usage do OpenAI trả về.
         */
        get: operations["get_usage_llm_usage_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Goals */
        get: operations["list_goals_goals_get"];
        put?: never;
        /**
         * Create Goal
         * @description research: true thì bắt đầu tự research ngay; không gọi được model thì không tạo mục tiêu (503 hoặc 429).
         */
        post: operations["create_goal_goals_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Goal */
        get: operations["get_goal_goals__goal_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update Goal */
        patch: operations["update_goal_goals__goal_id__patch"];
        trace?: never;
    };
    "/goals/{goal_id}/path": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Path */
        get: operations["get_path_goals__goal_id__path_get"];
        put?: never;
        /**
         * Create Path
         * @description Dựng lộ trình cho mục tiêu từ các đoạn đã phân tích. Không gọi model. Nếu đã có lịch, lịch chuyển sang
         *     lộ trình mới và các buổi sắp tới được xếp lại.
         */
        post: operations["create_path_goals__goal_id__path_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/schedule": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Schedule */
        get: operations["get_schedule_goals__goal_id__schedule_get"];
        put?: never;
        /**
         * Create Schedule
         * @description Xếp toàn bộ lộ trình mới nhất vào các ngày học. Tạo lại thì xóa lịch cũ, kể cả buổi đã đánh dấu lỡ.
         */
        post: operations["create_schedule_goals__goal_id__schedule_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{session_id}/missed": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Missed Options
         * @description Nếu lỡ buổi này thì xếp lại được bằng những cách nào. Chỉ tính, không đổi gì.
         */
        get: operations["missed_options_sessions__session_id__missed_get"];
        put?: never;
        /**
         * Mark Missed
         * @description Đánh dấu lỡ một buổi và xếp lại các buổi còn lại theo cách người học chọn.
         */
        post: operations["mark_missed_sessions__session_id__missed_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/schedule/adjust": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Adjust Schedule
         * @description Áp dụng một cách điều chỉnh do GET /goals/{goal_id}/schedule đề xuất, rồi xếp lại lịch.
         */
        post: operations["adjust_schedule_goals__goal_id__schedule_adjust_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/topic-suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Suggest Topics
         * @description Gợi ý chủ đề cho mục tiêu. Khái niệm đã trích có ngay; khi khớp ít, xếp một lượt hỏi model (tính vào giới hạn
         *     lượt gọi) cho analyzer và trả id để đọc lại bằng GET.
         */
        post: operations["suggest_topics_topic_suggestions_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/topic-suggestions/{suggestion_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Topic Suggestions */
        get: operations["get_topic_suggestions_topic_suggestions__suggestion_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/steps/{position}/lesson": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Lesson
         * @description Trang học của một bước. Chỉ đọc nội dung đã lưu, không gọi model.
         */
        get: operations["get_lesson_goals__goal_id__steps__position__lesson_get"];
        put?: never;
        /**
         * Request Lesson
         * @description Tạo mẹo và quiz cho nguồn đang học của bước (2 lượt gọi model: sinh, kiểm chứng). Đã có thì trả ngay, không gọi.
         */
        post: operations["request_lesson_goals__goal_id__steps__position__lesson_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/steps/{position}/not-understood": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Not Understood
         * @description Chưa hiểu: hiện cách giải thích khác của nguồn đang học; đã xem rồi thì chuyển sang nguồn dự phòng.
         */
        post: operations["not_understood_goals__goal_id__steps__position__not_understood_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/tips/{tip_id}/feedback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Tip Feedback */
        post: operations["tip_feedback_tips__tip_id__feedback_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/steps/{position}/attempts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Record Attempt
         * @description Ghi một lần trả lời, cập nhật mức nắm vững, quyết định bước tiếp, điều chỉnh lộ trình và lịch nếu cần.
         *
         *     Gửi lại cùng client_attempt_id: 200, trả đúng kết quả đã ghi, không tính thêm lần nào.
         */
        post: operations["record_attempt_goals__goal_id__steps__position__attempts_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/attempts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Attempts */
        get: operations["list_attempts_goals__goal_id__attempts_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/reviews/{review_id}/done": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Complete Review
         * @description Người học xác nhận đã ôn xong: bỏ lượt ôn khỏi phần việc còn lại và tính lại lịch.
         */
        post: operations["complete_review_goals__goal_id__reviews__review_id__done_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/progress": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Progress
         * @description Dashboard của một mục tiêu, chỉ đọc dữ liệu đã lưu.
         */
        get: operations["get_progress_goals__goal_id__progress_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/dashboard": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Dashboard
         * @description Tổng quan mọi mục tiêu của người học, chỉ đọc dữ liệu đã lưu.
         */
        get: operations["dashboard_dashboard_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/assessments/{slot}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Assessment */
        get: operations["get_assessment_goals__goal_id__assessments__slot__get"];
        put?: never;
        /** Submit Assessment */
        post: operations["submit_assessment_goals__goal_id__assessments__slot__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/{goal_id}/research": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Research
         * @description Trạng thái lượt research: trang đã lưu thành nguồn, trang bị bỏ kèm lý do, số đoạn đã trích khái niệm.
         */
        get: operations["get_research_goals__goal_id__research_get"];
        put?: never;
        /**
         * Start Research
         * @description Tìm trang web cho mục tiêu, lưu thành nguồn, trích khái niệm ở các đoạn nhắc tới chủ đề rồi dựng lại lộ trình.
         *     Gọi model một lần để tìm và tối đa MAX_ANALYSES lần để trích khái niệm. Đang chạy thì trả trạng thái hiện tại.
         */
        post: operations["start_research_goals__goal_id__research_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/data": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Delete My Data
         * @description Xóa file gốc (cả trang tự research tải về), đoạn, tác vụ chờ, kết quả và cache của model, lượt gọi model, mục tiêu, lộ trình, lịch,
         *     bài học, mẹo, quiz, đánh giá mẹo, lần trả lời và mức nắm vững của người học. Giữ tài khoản và phiên đăng nhập.
         *
         *     Tác vụ nền đang chạy được chờ cho xong rồi mới xóa, và bị khóa để không bắt đầu lại: kết quả của nó cũng bị xóa.
         *     Chưa có dữ liệu vector (pgvector chưa dùng) nên không có gì để xóa ở đó.
         */
        delete: operations["delete_my_data_me_data_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** Account */
        Account: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Email */
            email: string;
        };
        /** AdjustIn */
        AdjustIn: {
            /**
             * Option
             * @enum {string}
             */
            option: "scope" | "hours" | "deadline";
        };
        /** Adjustment */
        Adjustment: {
            /** Kind */
            kind: string;
            /** Concept Name */
            concept_name: string;
            /** Minutes */
            minutes: number;
            /** Reason */
            reason: string;
        };
        /** Analysis */
        Analysis: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /**
             * Status
             * @enum {string}
             */
            status: "queued" | "done" | "error";
            /** Error */
            error: string | null;
            /** Model */
            model: string;
            /** Prompt Version */
            prompt_version: string;
            /**
             * Requested At
             * Format: date-time
             */
            requested_at: string;
            /** Finished At */
            finished_at: string | null;
            /** Call Id */
            call_id: string | null;
            chunk: components["schemas"]["Chunk"];
            /** Concepts */
            concepts: components["schemas"]["Concept"][];
            /** Rejected */
            rejected: components["schemas"]["Rejected"][];
            usage: components["schemas"]["Usage"] | null;
        };
        /** AnalysisCount */
        AnalysisCount: {
            /** Total */
            total: number;
            /** Queued */
            queued: number;
            /** Done */
            done: number;
            /** Error */
            error: number;
        };
        /** AnswerIn */
        AnswerIn: {
            /**
             * Question Id
             * Format: uuid
             */
            question_id: string;
            /**
             * Choice
             * @description Vị trí lựa chọn (từ 0), cho câu trắc nghiệm
             */
            choice?: number | null;
            /**
             * Answer
             * @description Cụm chữ điền (câu điền chỗ trống) hoặc câu trả lời (tự luận ngắn)
             */
            answer?: string | null;
        };
        /** Assessment */
        Assessment: {
            /**
             * Path Id
             * Format: uuid
             */
            path_id: string;
            /**
             * Status
             * @enum {string}
             */
            status: "blocked" | "preparing" | "ready" | "completed";
            /** Message */
            message: string | null;
            /** Next Day */
            next_day: string | null;
            /** Preparation */
            preparation: components["schemas"]["Preparation"][];
            /** Questions */
            questions: components["schemas"]["AssessmentQuestion"][];
            result: components["schemas"]["AssessmentResult"] | null;
        };
        /** AssessmentIn */
        AssessmentIn: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Path Id
             * Format: uuid
             */
            path_id: string;
            /** Answers */
            answers: components["schemas"]["AnswerIn"][];
        };
        /** AssessmentMark */
        AssessmentMark: {
            question: components["schemas"]["AssessmentQuestion"];
            answer: components["schemas"]["AnswerIn"];
            result: components["schemas"]["AttemptResult"];
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /**
             * Source Id
             * Format: uuid
             */
            source_id: string;
            /** Review Reasons */
            review_reasons: string[];
        };
        /** AssessmentQuestion */
        AssessmentQuestion: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Position */
            position: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "multiple_choice" | "fill_blank" | "short_answer";
            /** Question */
            question: string;
            /** Options */
            options: string[];
            /** Points */
            points: number | null;
            /** Step */
            step: number;
            /** Concept Name */
            concept_name: string;
        };
        /** AssessmentResult */
        AssessmentResult: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Score Percent */
            score_percent: number;
            /** Correct */
            correct: number;
            /** Marks */
            marks: components["schemas"]["AssessmentMark"][];
            /** Schedule Recomputed */
            schedule_recomputed: boolean;
        };
        /** Attempt */
        Attempt: {
            /**
             * Attempt Id
             * Format: uuid
             */
            attempt_id: string;
            /**
             * Client Attempt Id
             * Format: uuid
             */
            client_attempt_id: string;
            /** Duplicate */
            duplicate: boolean;
            /**
             * Goal Id
             * Format: uuid
             */
            goal_id: string;
            /** Position */
            position: number;
            /**
             * Question Id
             * Format: uuid
             */
            question_id: string;
            concept: components["schemas"]["AttemptConcept"];
            result: components["schemas"]["AttemptResult"];
            mastery: components["schemas"]["AttemptMastery"];
            observed: components["schemas"]["AttemptObserved"];
            decision: components["schemas"]["Decision"];
            next_action: components["schemas"]["NextAction"];
            /** Adjustments */
            adjustments: components["schemas"]["Adjustment"][];
            /** Schedule Recomputed */
            schedule_recomputed: boolean;
        };
        /** AttemptConcept */
        AttemptConcept: {
            /** Key */
            key: string;
            /** Name */
            name: string;
        };
        /** AttemptIn */
        AttemptIn: {
            /**
             * Question Id
             * Format: uuid
             */
            question_id: string;
            /**
             * Choice
             * @description Vị trí lựa chọn (từ 0), cho câu trắc nghiệm
             */
            choice?: number | null;
            /**
             * Answer
             * @description Cụm chữ điền (câu điền chỗ trống) hoặc câu trả lời (tự luận ngắn)
             */
            answer?: string | null;
            /**
             * Client Attempt Id
             * Format: uuid
             * @description Khóa do ứng dụng tạo cho mỗi lần bấm Trả lời. Gửi lại cùng khóa chỉ được tính một lần.
             */
            client_attempt_id: string;
        };
        /** AttemptMastery */
        AttemptMastery: {
            /** Estimated Before */
            estimated_before: number;
            /** Estimated After */
            estimated_after: number;
            /** Label */
            label: string;
            /** Mastered */
            mastered: boolean;
            /** Note */
            note: string;
        };
        /** AttemptObserved */
        AttemptObserved: {
            /** Attempts */
            attempts: number;
            /** Correct */
            correct: number;
            /** Accuracy Percent */
            accuracy_percent: number;
            /** Note */
            note: string;
        };
        /** AttemptResult */
        AttemptResult: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "multiple_choice" | "fill_blank" | "short_answer";
            /** Correct */
            correct: boolean;
            /** Score */
            score: number;
            /** Correct Answer */
            correct_answer: string;
            /** Explanation */
            explanation: string;
            /** Explanation Verified */
            explanation_verified: boolean;
            quote: components["schemas"]["Quote"];
            /** Citation */
            citation: string;
            misconception: components["schemas"]["Misconception"] | null;
            tip: components["schemas"]["Tip"] | null;
            /** Message */
            message: string;
            /** Points Met */
            points_met?: components["schemas"]["GradedPoint"][];
            /** Points Missing */
            points_missing?: components["schemas"]["GradedPoint"][];
        };
        /** Body_upload_sources_post */
        Body_upload_sources_post: {
            /** File */
            file: string;
        };
        /** Chunk */
        Chunk: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Source Id
             * Format: uuid
             */
            source_id: string;
            /** Filename */
            filename: string;
            /** Position */
            position: number;
            /** Text */
            text: string;
            location: components["schemas"]["Location"];
            /** Citation */
            citation: string;
        };
        /** Completion */
        Completion: {
            /** Percent */
            percent: number | null;
            /** Completed Steps */
            completed_steps: number;
            /** Total Steps */
            total_steps: number;
            /** Text */
            text: string;
        };
        /** Concept */
        Concept: {
            /** Name */
            name: string;
            /** Aliases */
            aliases: string[];
            /** Dropped Aliases */
            dropped_aliases?: string[];
            /** Defined Here */
            defined_here: boolean;
            quote: components["schemas"]["Quote"];
            /** Prerequisites */
            prerequisites: components["schemas"]["Prerequisite"][];
        };
        /** ConceptEvidence */
        ConceptEvidence: {
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /**
             * Source Id
             * Format: uuid
             */
            source_id: string;
            /** Filename */
            filename: string;
            location: components["schemas"]["Location"];
            /** Rank */
            rank: number;
            /** Defined Here */
            defined_here: boolean;
            quote: components["schemas"]["Quote"];
            /** Citation */
            citation: string;
        };
        /** Credentials */
        Credentials: {
            /** Email */
            email: string;
            /** Password */
            password: string;
        };
        /** Dashboard */
        Dashboard: {
            /** Goals */
            goals: components["schemas"]["GoalSummary"][];
            /** Message */
            message: string | null;
            definitions: components["schemas"]["Definitions"];
        };
        /** DeadlineCheck */
        DeadlineCheck: {
            /** Feasible */
            feasible: boolean;
            /** Shortfall Minutes */
            shortfall_minutes: number;
            /** Message */
            message: string;
            /** Options */
            options: (components["schemas"]["ScopeOption"] | components["schemas"]["HoursOption"] | components["schemas"]["DeadlineOption"])[];
        };
        /** DeadlineOption */
        DeadlineOption: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            option: "deadline";
            /** Label */
            label: string;
            /**
             * Deadline
             * Format: date
             */
            deadline: string;
            /** Message */
            message: string;
        };
        /** DeadlineSummary */
        DeadlineSummary: {
            /** Feasible */
            feasible: boolean;
            /** Shortfall Minutes */
            shortfall_minutes: number;
            /** Message */
            message: string;
        };
        /** Decision */
        Decision: {
            /** Action */
            action: string;
            /** Message */
            message: string;
            /** Position */
            position?: number | null;
            /** Question Id */
            question_id?: string | null;
            switched_source?: components["schemas"]["SwitchedSource"] | null;
        };
        /** Definitions */
        Definitions: {
            /** Completion */
            completion: string;
            /** Estimated Mastery */
            estimated_mastery: string;
            /** Observed Score */
            observed_score: string;
            /** Sessions */
            sessions: string;
        };
        /** EstimatedMastery */
        EstimatedMastery: {
            /** Value */
            value: number | null;
            /** Label */
            label: string;
        };
        /**
         * Evidence
         * @description Căn cứ của một cạnh hoặc một phần còn thiếu. citation là null khi đoạn không còn trong đồ thị.
         */
        Evidence: {
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            quote: components["schemas"]["Quote"];
            /** Citation */
            citation: string | null;
        };
        /** ExtraOption */
        ExtraOption: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            option: "extra";
            /** Days */
            days: components["schemas"]["MakeupDay"][];
        };
        /** FormulaCheck */
        FormulaCheck: {
            /** Expression */
            expression: string;
            /** Value */
            value: number;
        };
        /**
         * FormulaExample
         * @description Ví dụ thay số cho một công thức trong đoạn: công thức có nguyên văn trong câu trích, phép tính đã được
         *     máy chủ tính lại và model kiểm chứng.
         */
        FormulaExample: {
            /** Formula */
            formula: string;
            /** Example */
            example: string;
            quote: components["schemas"]["Quote"];
            /** Checks */
            checks: components["schemas"]["FormulaCheck"][];
        };
        /** FoundSource */
        FoundSource: {
            /**
             * Source Id
             * Format: uuid
             */
            source_id: string;
            /** Url */
            url: string;
            /** Title */
            title: string;
            /** Topic */
            topic: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "processing" | "done" | "error";
            /** Filename */
            filename: string;
        };
        /** Goal */
        Goal: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Title */
            title: string;
            /** Topics */
            topics: string[];
            /** Study Days */
            study_days: number[];
            /** Minutes Per Week */
            minutes_per_week: number;
            /** Hours Per Week */
            hours_per_week: number;
            /**
             * Deadline
             * Format: date
             */
            deadline: string;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** GoalIn */
        GoalIn: {
            /**
             * Title
             * @description Mục tiêu bằng lời của người học
             */
            title: string;
            /**
             * Topics
             * @description Các khái niệm hoặc chủ đề cần đạt
             */
            topics: string[];
            /**
             * Study Days
             * @description 1 = thứ Hai … 7 = Chủ Nhật
             */
            study_days: number[];
            /** Hours Per Week */
            hours_per_week: number;
            /**
             * Deadline
             * Format: date
             */
            deadline: string;
            /**
             * Research
             * @description Tự tìm tài liệu trên web cho mục tiêu (gọi model, tốn phí)
             * @default false
             */
            research: boolean;
        };
        /** GoalPatch */
        GoalPatch: {
            /** Title */
            title?: string | null;
            /** Topics */
            topics?: string[] | null;
            /** Study Days */
            study_days?: number[] | null;
            /** Hours Per Week */
            hours_per_week?: number | null;
            /** Deadline */
            deadline?: string | null;
        };
        /** GoalSummary */
        GoalSummary: {
            goal: components["schemas"]["Goal"];
            /** Path Id */
            path_id: string | null;
            completion: components["schemas"]["Completion"] | null;
            observed: components["schemas"]["Observed"] | null;
            next_action: components["schemas"]["NextAction"];
            schedule: components["schemas"]["ScheduleSummary"] | null;
        };
        /** GradedPoint */
        GradedPoint: {
            /** Point */
            point: string;
            quote: components["schemas"]["Quote"];
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /** Citation */
            citation: string;
            /** Open */
            open: string;
        };
        /** GraphConcept */
        GraphConcept: {
            /** Key */
            key: string;
            /** Name */
            name: string;
            /** Aliases */
            aliases: string[];
            /** Rank */
            rank: number;
            /** Evidence */
            evidence: components["schemas"]["ConceptEvidence"][];
        };
        /** GraphEdge */
        GraphEdge: {
            /** From */
            from: string;
            /** To */
            to: string;
            /** From Name */
            from_name: string;
            /** To Name */
            to_name: string;
            /** Confidence */
            confidence: number;
            signals: components["schemas"]["Signals"];
            /** Evidence */
            evidence: components["schemas"]["Evidence"][];
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /** HiddenTip */
        HiddenTip: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Message */
            message: string;
        };
        /** Highlight */
        Highlight: {
            /** Start */
            start: number;
            /** End */
            end: number;
            /** Text */
            text: string;
            /** Label */
            label: string;
            /**
             * Tip Id
             * Format: uuid
             */
            tip_id: string;
        };
        /** Hint */
        Hint: {
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /**
             * Source Id
             * Format: uuid
             */
            source_id?: string;
            /** Filename */
            filename: string;
            location: components["schemas"]["Location"];
            /** Citation */
            citation: string;
        };
        /** HoursOption */
        HoursOption: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            option: "hours";
            /** Label */
            label: string;
            /** Minutes Per Week */
            minutes_per_week: number;
            /** Hours Per Week */
            hours_per_week: number;
            /** Message */
            message: string;
        };
        /** KnowledgeGraph */
        KnowledgeGraph: {
            /** Concepts */
            concepts: components["schemas"]["GraphConcept"][];
            /** Edges */
            edges: components["schemas"]["GraphEdge"][];
            /** Removed Edges */
            removed_edges: components["schemas"]["RemovedEdge"][];
            /** Unresolved */
            unresolved: components["schemas"]["Unresolved"][];
        };
        /** LearningPath */
        LearningPath: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Goal Id
             * Format: uuid
             */
            goal_id: string;
            /** Topics */
            topics: string[];
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Stale */
            stale: boolean;
            /** Message */
            message: string | null;
            /** Estimate Note */
            estimate_note: string;
            /** Steps */
            steps: components["schemas"]["Step"][];
            /** Missing */
            missing: components["schemas"]["Missing"][];
            graph: components["schemas"]["KnowledgeGraph"];
        };
        /** LessonConcept */
        LessonConcept: {
            /** Key */
            key: string;
            /** Name */
            name: string;
            /** Aliases */
            aliases: string[];
        };
        /** LessonInfo */
        LessonInfo: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Status
             * @enum {string}
             */
            status: "queued" | "done" | "error";
            /** Error */
            error: string | null;
            /** Model */
            model: string;
            /** Prompt Version */
            prompt_version: string;
            /**
             * Requested At
             * Format: date-time
             */
            requested_at: string;
            /** Finished At */
            finished_at: string | null;
            /** Usage */
            usage: unknown;
        };
        /** LessonSource */
        LessonSource: {
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /**
             * Source Id
             * Format: uuid
             */
            source_id: string;
            /** Filename */
            filename: string;
            location: components["schemas"]["Location"];
            /** Citation */
            citation: string;
            /** Text */
            text: string;
            /** Is Backup */
            is_backup: boolean;
            /** Backup Sources Left */
            backup_sources_left: number;
        };
        /** LessonView */
        LessonView: {
            /**
             * Goal Id
             * Format: uuid
             */
            goal_id: string;
            /**
             * Path Id
             * Format: uuid
             */
            path_id: string;
            /** Position */
            position: number;
            concept: components["schemas"]["LessonConcept"];
            /** Is Target */
            is_target: boolean;
            /** Reason */
            reason: string;
            source: components["schemas"]["LessonSource"];
            lesson: components["schemas"]["LessonInfo"] | null;
            opening_tip: components["schemas"]["Tip"] | null;
            alternative_tip: components["schemas"]["Tip"] | null;
            /** Practice */
            practice: components["schemas"]["Practice"][];
            /** Highlights */
            highlights: components["schemas"]["Highlight"][];
            /** Formula Examples */
            formula_examples: components["schemas"]["FormulaExample"][];
            /** Distinctions */
            distinctions: components["schemas"]["Tip"][];
            quiz: components["schemas"]["Quiz"];
            /** Rejected */
            rejected: components["schemas"]["RejectedItem"][];
            /** Hidden Tips */
            hidden_tips: components["schemas"]["HiddenTip"][];
            /** Reviews */
            reviews: components["schemas"]["Review"][];
            not_understood: components["schemas"]["NotUnderstood"];
        };
        /** Location */
        Location: {
            /** Page */
            page?: number;
            /** Slide */
            slide?: number;
            /** Notes */
            notes?: boolean;
            /** Heading Path */
            heading_path?: string[];
            /** Paragraph */
            paragraph?: number;
            /** Paragraph End */
            paragraph_end?: number;
            /** Line Start */
            line_start?: number;
            /** Line End */
            line_end?: number;
            /** Box */
            box?: number[];
            /** Ocr Confidence */
            ocr_confidence?: number;
        };
        /** LongerOption */
        LongerOption: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            option: "longer";
            /** Minutes Per Week */
            minutes_per_week: number;
            /** Minutes Per Study Day */
            minutes_per_study_day: number;
            /**
             * Ends On
             * Format: date
             */
            ends_on: string;
            /** Meets Deadline */
            meets_deadline: boolean;
        };
        /** MakeupDay */
        MakeupDay: {
            /**
             * Day
             * Format: date
             */
            day: string;
            /** Minutes */
            minutes: number;
            /** At End */
            at_end: boolean;
            /**
             * Ends On
             * Format: date
             */
            ends_on: string;
            /** Meets Deadline */
            meets_deadline: boolean;
        };
        /** Misconception */
        Misconception: {
            /** Option Index */
            option_index: number;
            /** Option */
            option: string;
            /** Confused With */
            confused_with: string;
            /** Why Wrong */
            why_wrong: string | null;
        };
        /** MissedIn */
        MissedIn: {
            /**
             * Option
             * @description longer: tăng thời gian các buổi còn lại; extra: thêm một buổi bù
             * @enum {string}
             */
            option: "longer" | "extra";
            /**
             * Day
             * @description Ngày của buổi bù, một trong các ngày GET đề xuất
             */
            day?: string | null;
        };
        /** MissedOptions */
        MissedOptions: {
            /**
             * Session Id
             * Format: uuid
             */
            session_id: string;
            /**
             * Planned End
             * Format: date
             */
            planned_end: string;
            /** Minutes Per Week */
            minutes_per_week: number;
            /** Minutes Per Study Day */
            minutes_per_study_day: number;
            /** Remaining */
            remaining: number;
            /** Options */
            options: (components["schemas"]["LongerOption"] | components["schemas"]["ExtraOption"])[];
        };
        /** Missing */
        Missing: {
            /** Name */
            name: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "topic" | "prerequisite";
            /** Message */
            message: string;
            /** Needed By */
            needed_by?: string[];
            /** Evidence */
            evidence?: components["schemas"]["Evidence"][];
            /** Unanalyzed Chunks */
            unanalyzed_chunks?: components["schemas"]["Hint"][];
        };
        /** MnemonicPart */
        MnemonicPart: {
            /** Cue */
            cue: string;
            /** Term */
            term: string;
        };
        /** NextAction */
        NextAction: {
            /**
             * Action
             * @enum {string}
             */
            action: "review" | "study" | "done" | "none" | "create_path";
            /** Position */
            position: number | null;
            /**
             * Review Id
             * Format: uuid
             */
            review_id?: string;
            /** Message */
            message: string;
        };
        /** NotUnderstood */
        NotUnderstood: {
            /** Count */
            count: number;
            last_action: components["schemas"]["NotUnderstoodAction"] | null;
        };
        /** NotUnderstoodAction */
        NotUnderstoodAction: {
            /**
             * Action
             * @enum {string}
             */
            action: "alternative_tip" | "backup_source" | "generate_first" | "exhausted";
            /** Message */
            message: string;
        };
        /** Observed */
        Observed: {
            /** Attempts */
            attempts: number;
            /** Correct */
            correct: number;
            /** Accuracy Percent */
            accuracy_percent: number | null;
            /** Label */
            label: string | null;
        };
        /** OtherConcept */
        OtherConcept: {
            /** Key */
            key: string;
            /** Name */
            name: string;
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            quote: components["schemas"]["Quote"];
            /** Citation */
            citation?: string | null;
        };
        /** PathVersion */
        PathVersion: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Step Count */
            step_count: number;
            /** Added Topics */
            added_topics: string[];
            /** Removed Topics */
            removed_topics: string[];
            /** Reason */
            reason: string | null;
        };
        /** PendingReview */
        PendingReview: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "review_tip" | "review_prerequisite" | "review_source" | "switch_source" | "need_source";
            /** Concept Name */
            concept_name: string;
            /** Minutes */
            minutes: number;
            /** Reason */
            reason: string;
        };
        /** Practice */
        Practice: {
            /** Knowledge Type */
            knowledge_type: string;
            /** Label */
            label: string;
            /** Method */
            method: string;
            /** Why */
            why: string;
            quote: components["schemas"]["Quote"] | null;
        };
        /** Preparation */
        Preparation: {
            /** Step */
            step: number;
            /** Concept Name */
            concept_name: string;
            /**
             * Status
             * @enum {string}
             */
            status: "not_generated" | "generating" | "error" | "insufficient";
        };
        /** Prerequisite */
        Prerequisite: {
            /** Name */
            name: string;
            quote: components["schemas"]["Quote"];
        };
        /** Progress */
        Progress: {
            goal: components["schemas"]["Goal"];
            /** Path Id */
            path_id: string | null;
            completion: components["schemas"]["Completion"] | null;
            observed: components["schemas"]["Observed"] | null;
            next_action: components["schemas"]["NextAction"];
            schedule: components["schemas"]["ScheduleSummary"] | null;
            definitions: components["schemas"]["Definitions"];
            /** Path Message */
            path_message: string | null;
            /** Steps */
            steps: components["schemas"]["ProgressStep"][];
            /** Upcoming Reviews */
            upcoming_reviews: components["schemas"]["UpcomingReview"][];
            /** Adjustments */
            adjustments: components["schemas"]["ProgressAdjustment"][];
            /** Path Versions */
            path_versions: components["schemas"]["PathVersion"][];
        };
        /** ProgressAdjustment */
        ProgressAdjustment: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "review_tip" | "review_prerequisite" | "review_source" | "switch_source" | "need_source";
            /** Concept Name */
            concept_name: string;
            /** Minutes */
            minutes: number;
            /** Reason */
            reason: string;
            /** Position */
            position: number;
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "done" | "info";
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Done At */
            done_at: string | null;
            /**
             * Attempt Id
             * Format: uuid
             */
            attempt_id: string;
            /** In Current Path */
            in_current_path: boolean;
        };
        /** ProgressStep */
        ProgressStep: {
            /** Position */
            position: number;
            concept: components["schemas"]["AttemptConcept"];
            /**
             * Status
             * @enum {string}
             */
            status: "Chưa làm bài" | "Đang học" | "Đã nắm";
            estimated_mastery: components["schemas"]["EstimatedMastery"];
            observed: components["schemas"]["StepObserved"];
            /** Pending Reviews */
            pending_reviews: components["schemas"]["PendingReview"][];
            /** Estimated Minutes */
            estimated_minutes: number;
        };
        /** Question */
        Question: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Position */
            position: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "multiple_choice" | "fill_blank" | "short_answer";
            /** Question */
            question: string;
            /** Options */
            options: string[];
            /** Points */
            points: number | null;
        };
        /** Quiz */
        Quiz: {
            /**
             * Status
             * @enum {string}
             */
            status: "not_generated" | "generating" | "error" | "ready" | "insufficient";
            /** Message */
            message: string | null;
            /** Questions */
            questions: components["schemas"]["Question"][];
        };
        /**
         * Quote
         * @description start, end đếm theo điểm mã Unicode trong text của đoạn.
         */
        Quote: {
            /** Text */
            text: string;
            /** Start */
            start: number;
            /** End */
            end: number;
        };
        /** Rejected */
        Rejected: {
            /** Item */
            item: unknown;
            /** Concept */
            concept?: string;
            /** Reason */
            reason: string;
        };
        /** RejectedItem */
        RejectedItem: {
            /** Type */
            type: string;
            /** Summary */
            summary: string | null;
            /** Reason */
            reason: string;
        };
        /** RejectedPage */
        RejectedPage: {
            /** Url */
            url: string | null;
            /** Reason */
            reason: string;
        };
        /** RemovedEdge */
        RemovedEdge: {
            /** From */
            from: string;
            /** To */
            to: string;
            /** From Name */
            from_name: string;
            /** To Name */
            to_name: string;
            /** Confidence */
            confidence: number;
            signals: components["schemas"]["Signals"];
            /** Evidence */
            evidence: components["schemas"]["Evidence"][];
            /** Reason */
            reason: string;
        };
        /** Research */
        Research: {
            /**
             * Goal Id
             * Format: uuid
             */
            goal_id: string;
            /**
             * Status
             * @enum {string}
             */
            status: "searching" | "reading" | "analyzing" | "done" | "error";
            /** Error */
            error: string | null;
            /** Message */
            message: string | null;
            /** Sources */
            sources: components["schemas"]["FoundSource"][];
            /** Rejected */
            rejected: components["schemas"]["RejectedPage"][];
            analyses: components["schemas"]["AnalysisCount"];
            /**
             * Started At
             * Format: date-time
             */
            started_at: string;
            /** Finished At */
            finished_at: string | null;
            /** Max Sources */
            max_sources: number;
        };
        /** Review */
        Review: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "review_tip" | "review_prerequisite" | "review_source" | "switch_source" | "need_source";
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "info";
            /** Concept Name */
            concept_name: string;
            /** Minutes */
            minutes: number;
            /** Reason */
            reason: string;
            source: components["schemas"]["ReviewSource"] | null;
            tip: components["schemas"]["Tip"] | null;
        };
        /** ReviewSource */
        ReviewSource: {
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /**
             * Source Id
             * Format: uuid
             */
            source_id: string;
            /** Citation */
            citation: string;
        };
        /** Schedule */
        Schedule: {
            /**
             * Goal Id
             * Format: uuid
             */
            goal_id: string;
            /**
             * Path Id
             * Format: uuid
             */
            path_id: string;
            /** Stale */
            stale: boolean;
            /**
             * Start Date
             * Format: date
             */
            start_date: string;
            /**
             * Deadline
             * Format: date
             */
            deadline: string;
            /** Study Days */
            study_days: number[];
            /** Minutes Per Week */
            minutes_per_week: number;
            /** Minutes Per Study Day */
            minutes_per_study_day: number;
            /** Estimate Note */
            estimate_note: string;
            /** Total Planned Minutes */
            total_planned_minutes: number;
            /** Weeks */
            weeks: components["schemas"]["WeekTotal"][];
            /** Sessions */
            sessions: components["schemas"]["StudySession"][];
            deadline_check: components["schemas"]["DeadlineCheck"];
        };
        /** ScheduleIn */
        ScheduleIn: {
            /**
             * Start Date
             * @description Mặc định hôm nay; không sớm hơn hôm nay
             */
            start_date?: string | null;
        };
        /** ScheduleSummary */
        ScheduleSummary: {
            next_session: components["schemas"]["StudySession"] | null;
            /** Total Planned Minutes */
            total_planned_minutes: number;
            deadline_check: components["schemas"]["DeadlineSummary"];
            sessions: components["schemas"]["SessionCounts"];
        };
        /** ScopeOption */
        ScopeOption: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            option: "scope";
            /** Label */
            label: string;
            /** Keep Topics */
            keep_topics: string[];
            /** Drop Topics */
            drop_topics: string[];
            /** Message */
            message: string;
        };
        /** Session */
        Session: {
            /** Token */
            token: string;
        };
        /** SessionCounts */
        SessionCounts: {
            /** Studied */
            studied: number | null;
            /** Studied Label */
            studied_label: string | null;
            /** Remaining */
            remaining: number;
            /** Remaining Minutes */
            remaining_minutes: number;
            /** Past */
            past: number;
            /** Missed */
            missed: number;
        };
        /** SessionItem */
        SessionItem: {
            /** Step */
            step: number | string;
            /** Minutes */
            minutes: number;
            /** Concept Key */
            concept_key: string;
            /** Concept Name */
            concept_name: string;
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /**
             * Review Id
             * Format: uuid
             */
            review_id?: string;
            /** Part */
            part?: number;
            /** Parts */
            parts?: number;
            /** Source Id */
            source_id: string | null;
            /** Citation */
            citation: string | null;
        };
        /** Signals */
        Signals: {
            /** Llm */
            llm: number;
            /** Order */
            order: number;
            /** Refd */
            refd: number;
        };
        /** Source */
        Source: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Filename */
            filename: string;
            /**
             * Status
             * @enum {string}
             */
            status: "processing" | "done" | "error";
            /** Error */
            error: string | null;
            /** Warning */
            warning: string | null;
            /** Url */
            url: string | null;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
        };
        /** SourceChunks */
        SourceChunks: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Filename */
            filename: string;
            /**
             * Status
             * @enum {string}
             */
            status: "processing" | "done" | "error";
            /** Error */
            error: string | null;
            /** Warning */
            warning: string | null;
            /** Url */
            url: string | null;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Chunks */
            chunks: components["schemas"]["Chunk"][];
        };
        /** SourceUrl */
        SourceUrl: {
            /**
             * Url
             * @description Link trang web hoặc file PDF
             */
            url: string;
        };
        /** Step */
        Step: {
            /** Position */
            position: number;
            /** Concept Key */
            concept_key: string;
            /** Concept Name */
            concept_name: string;
            /** Aliases */
            aliases: string[];
            /** Is Target */
            is_target: boolean;
            /** Reason */
            reason: string;
            /** Requires */
            requires: string[];
            /** Estimated Minutes */
            estimated_minutes: number;
            quote: components["schemas"]["Quote"];
            /** Backup Chunk Ids */
            backup_chunk_ids: string[];
            chunk: components["schemas"]["Chunk"];
            /** Open */
            open: string;
        };
        /** StepObserved */
        StepObserved: {
            /** Attempts */
            attempts: number;
            /** Correct */
            correct: number;
            /** Accuracy Percent */
            accuracy_percent: number | null;
            /** Label */
            label: string | null;
            /** Last Attempt At */
            last_attempt_at: string | null;
        };
        /** StudySession */
        StudySession: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Date
             * Format: date
             */
            date: string;
            /** Week */
            week: string;
            /** Weekday */
            weekday: string;
            /** Minutes */
            minutes: number;
            /**
             * Status
             * @enum {string}
             */
            status: "planned" | "missed" | "completed";
            /** After Deadline */
            after_deadline: boolean;
            /** Makeup */
            makeup: boolean;
            /** Items */
            items: components["schemas"]["SessionItem"][];
        };
        /** SwitchedSource */
        SwitchedSource: {
            /**
             * Chunk Id
             * Format: uuid
             */
            chunk_id: string;
            /** Citation */
            citation: string;
        };
        /** Tip */
        Tip: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Role
             * @enum {string}
             */
            role: "opening" | "alternative" | "distinction";
            /**
             * Kind
             * @enum {string}
             */
            kind: "analogy" | "example" | "mnemonic" | "distinction";
            /** Text */
            text: string;
            quote: components["schemas"]["Quote"];
            /** Citation */
            citation: string;
            my_feedback: components["schemas"]["TipRating"] | null;
            limits?: components["schemas"]["TipLimits"];
            /** Mnemonic */
            mnemonic?: components["schemas"]["MnemonicPart"][];
            other_concept?: components["schemas"]["OtherConcept"];
        };
        /** TipFeedbackIn */
        TipFeedbackIn: {
            /**
             * Rating
             * @description helpful: mẹo này giúp mình; confusing: khó hiểu; wrong: mẹo sai (mẹo bị ẩn khỏi trang học của bạn)
             * @enum {string}
             */
            rating: "helpful" | "confusing" | "wrong";
            /** Note */
            note?: string | null;
        };
        /** TipLimits */
        TipLimits: {
            /** Holds */
            holds: string;
            /** Breaks */
            breaks: string;
            /** Note */
            note: string;
        };
        /** TipRating */
        TipRating: {
            /**
             * Rating
             * @enum {string}
             */
            rating: "helpful" | "confusing" | "wrong";
            /** Note */
            note: string | null;
        };
        /** TopicSuggestion */
        TopicSuggestion: {
            /** Name */
            name: string;
            /**
             * Origin
             * @enum {string}
             */
            origin: "tai_lieu" | "model";
        };
        /**
         * TopicSuggestions
         * @description id là null khi không cần hỏi model. status "queued": đọc lại bằng GET tới khi xong.
         */
        TopicSuggestions: {
            /** Id */
            id: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "queued" | "done" | "error";
            /** Suggestions */
            suggestions: components["schemas"]["TopicSuggestion"][];
            /** Message */
            message: string | null;
        };
        /** TopicsIn */
        TopicsIn: {
            /**
             * Title
             * @description Mục tiêu bằng lời của người học
             */
            title: string;
        };
        /** Unresolved */
        Unresolved: {
            /** Name */
            name: string;
            /** Needed By */
            needed_by: string[];
            /** Evidence */
            evidence: components["schemas"]["Evidence"][];
        };
        /** UpcomingReview */
        UpcomingReview: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "review_tip" | "review_prerequisite" | "review_source" | "switch_source" | "need_source";
            /** Concept Name */
            concept_name: string;
            /** Minutes */
            minutes: number;
            /** Reason */
            reason: string;
            /** Position */
            position: number;
            /** Date */
            date: string | null;
            source: components["schemas"]["ReviewSource"] | null;
        };
        /** Usage */
        Usage: {
            /** Input Tokens */
            input_tokens: number | null;
            /** Cached Input Tokens */
            cached_input_tokens: number | null;
            /** Output Tokens */
            output_tokens: number | null;
            /** Reasoning Tokens */
            reasoning_tokens: number | null;
            /** Total Tokens */
            total_tokens: number | null;
            /** Response Id */
            response_id: string | null;
            /** Called At */
            called_at: string | null;
        };
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
            /** Input */
            input?: unknown;
            /** Context */
            ctx?: Record<string, never>;
        };
        /** Verification */
        Verification: {
            /** Email */
            email: string;
            /** Password */
            password: string;
            /** Code */
            code: string;
        };
        /** WeekTotal */
        WeekTotal: {
            /** Week */
            week: string;
            /** Minutes */
            minutes: number;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    register_auth_register_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Credentials"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    verify_auth_verify_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Verification"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Account"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    login_auth_login_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Credentials"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Session"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    logout_auth_logout_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    list_sources_sources_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Source"][];
                };
            };
        };
    };
    upload_sources_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["Body_upload_sources_post"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Source"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    from_url_sources_url_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SourceUrl"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Source"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_source_sources__source_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Source"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_source_sources__source_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    reprocess_sources__source_id__reprocess_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Source"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_file_sources__source_id__file_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_chunks_sources__source_id__chunks_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SourceChunks"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_chunk_chunks__chunk_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chunk_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Chunk"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_analysis_chunks__chunk_id__analysis_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chunk_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Analysis"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    request_analysis_chunks__chunk_id__analysis_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chunk_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Analysis"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_concepts_concepts_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    get_usage_llm_usage_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    list_goals_goals_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Goal"][];
                };
            };
        };
    };
    create_goal_goals_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GoalIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Goal"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_goal_goals__goal_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Goal"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_goal_goals__goal_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GoalPatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_path_goals__goal_id__path_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LearningPath"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_path_goals__goal_id__path_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LearningPath"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_schedule_goals__goal_id__schedule_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Schedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_schedule_goals__goal_id__schedule_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ScheduleIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Schedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    missed_options_sessions__session_id__missed_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MissedOptions"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    mark_missed_sessions__session_id__missed_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MissedIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Schedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    adjust_schedule_goals__goal_id__schedule_adjust_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdjustIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Schedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    suggest_topics_topic_suggestions_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TopicsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TopicSuggestions"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_topic_suggestions_topic_suggestions__suggestion_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                suggestion_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TopicSuggestions"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_lesson_goals__goal_id__steps__position__lesson_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
                position: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LessonView"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    request_lesson_goals__goal_id__steps__position__lesson_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
                position: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LessonView"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    not_understood_goals__goal_id__steps__position__not_understood_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
                position: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LessonView"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    tip_feedback_tips__tip_id__feedback_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                tip_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TipFeedbackIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    record_attempt_goals__goal_id__steps__position__attempts_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
                position: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AttemptIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Attempt"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_attempts_goals__goal_id__attempts_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    complete_review_goals__goal_id__reviews__review_id__done_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
                review_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Progress"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_progress_goals__goal_id__progress_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Progress"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    dashboard_dashboard_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Dashboard"];
                };
            };
        };
    };
    get_assessment_goals__goal_id__assessments__slot__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
                slot: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Assessment"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    submit_assessment_goals__goal_id__assessments__slot__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
                slot: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AssessmentIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AssessmentResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_research_goals__goal_id__research_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Research"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    start_research_goals__goal_id__research_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                goal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Research"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_my_data_me_data_delete: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    health_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
}
