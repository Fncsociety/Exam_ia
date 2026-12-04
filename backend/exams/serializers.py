from rest_framework import serializers
from .models import Exam, Question, QuestionOption, ExamAttempt, Answer, EventLog, ExamRegistration
from grading.services import attempt_summary


class QuestionOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuestionOption
        fields = ["id", "text", "is_correct", "order"]


class QuestionStudentSerializer(serializers.ModelSerializer):
    options = serializers.SerializerMethodField()

    class Meta:
        model = Question
        fields = ["id", "prompt", "type", "points", "order", "options"]

    def get_options(self, obj):
        return [{"id": o.id, "text": o.text, "order": o.order} for o in obj.options.all()]


class QuestionTeacherSerializer(serializers.ModelSerializer):
    options = QuestionOptionSerializer(many=True, required=False)

    class Meta:
        model = Question
        fields = ["id", "exam", "prompt", "type", "points", "order", "rubric", "options"]
        read_only_fields = ["id", "exam"]

    def validate(self, attrs):
        question_type = attrs.get("type", getattr(self.instance, "type", None))
        options = attrs.get("options")
        if options is None:
            if self.instance is None:
                options = []
            elif question_type != self.instance.type:
                options = list(self.instance.options.values("text", "is_correct", "order"))
            else:
                return attrs

        if question_type == Question.Type.TEXT:
            if options:
                raise serializers.ValidationError({"options": "Une question rédigée ne peut pas avoir d’options."})
            return attrs

        correct_count = sum(option.get("is_correct", False) for option in options)
        if not options:
            raise serializers.ValidationError({"options": "Ajoutez au moins une option."})
        if question_type == Question.Type.MCQ_SINGLE and correct_count != 1:
            raise serializers.ValidationError({"options": "Un QCM à réponse unique doit avoir exactement une bonne réponse."})
        if question_type == Question.Type.MCQ_MULTIPLE and correct_count < 1:
            raise serializers.ValidationError({"options": "Cochez au moins une bonne réponse."})
        return attrs

    def create(self, validated_data):
        options = validated_data.pop("options", [])
        question = Question.objects.create(**validated_data)
        for i, opt in enumerate(options):
            QuestionOption.objects.create(question=question, order=opt.get("order", i), **{
                k: v for k, v in opt.items() if k != "order"
            })
        return question

    def update(self, instance, validated_data):
        options = validated_data.pop("options", None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        if options is not None:
            instance.options.all().delete()
            for i, opt in enumerate(options):
                QuestionOption.objects.create(question=instance, order=opt.get("order", i), **{
                    k: v for k, v in opt.items() if k != "order"
                })
        return instance


class ExamSerializer(serializers.ModelSerializer):
    registration_status = serializers.SerializerMethodField()
    course_title = serializers.CharField(source="course.title", read_only=True)
    teacher_name = serializers.CharField(source="course.teacher.full_name", read_only=True)

    class Meta:
        model = Exam
        fields = ["id", "course", "title", "instructions", "duration_minutes",
                  "opens_at", "closes_at", "status", "created_at", "registration_status", "course_title", "teacher_name"]
        read_only_fields = ["id", "created_at"]

    def get_registration_status(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated or request.user.role != "student":
            return None
        registration = obj.registrations.filter(student=request.user).only("status").first()
        return registration.status if registration else None

    def validate(self, attrs):
        duration = attrs.get("duration_minutes", getattr(self.instance, "duration_minutes", None))
        opens_at = attrs.get("opens_at", getattr(self.instance, "opens_at", None))
        closes_at = attrs.get("closes_at", getattr(self.instance, "closes_at", None))
        if duration is not None and duration < 1:
            raise serializers.ValidationError({"duration_minutes": "La durée doit être supérieure à zéro."})
        if opens_at is not None and closes_at is not None and closes_at <= opens_at:
            raise serializers.ValidationError({"closes_at": "La fermeture doit être postérieure à l’ouverture."})
        return attrs


class AnswerSerializer(serializers.ModelSerializer):
    final_score = serializers.SerializerMethodField()
    final_comment = serializers.SerializerMethodField()

    class Meta:
        model = Answer
        fields = ["id", "question", "text_answer", "selected_option_ids", "updated_at", "final_score", "final_comment"]
        read_only_fields = ["id", "updated_at"]

    def get_final_score(self, obj):
        grade = getattr(obj, "final_grade", None)
        return str(grade.score) if grade else None

    def get_final_comment(self, obj):
        grade = getattr(obj, "final_grade", None)
        return grade.comment if grade else ""


class EventLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = EventLog
        fields = ["id", "kind", "metadata", "created_at"]


class ExamAttemptSerializer(serializers.ModelSerializer):
    deadline = serializers.SerializerMethodField()
    student_email = serializers.EmailField(source="student.email", read_only=True)
    score_summary = serializers.SerializerMethodField()

    class Meta:
        model = ExamAttempt
        fields = ["id", "exam", "student", "started_at", "submitted_at",
                  "status", "deadline", "student_email", "score_summary"]
        read_only_fields = ["id", "exam", "student", "started_at", "submitted_at",
                            "status", "deadline"]

    def get_deadline(self, obj):
        return obj.deadline()

    def get_score_summary(self, obj):
        return attempt_summary(obj)


class ExamRegistrationSerializer(serializers.ModelSerializer):
    student_email = serializers.EmailField(source="student.email", read_only=True)
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    promotion_label = serializers.StringRelatedField(source="student.promotion", read_only=True)
    exam_title = serializers.CharField(source="exam.title", read_only=True)

    class Meta:
        model = ExamRegistration
        fields = ["id", "exam", "exam_title", "student", "student_email", "student_name", "promotion_label", "status", "requested_at", "reviewed_at"]
        read_only_fields = fields
