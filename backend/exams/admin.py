from django.contrib import admin
from .models import Exam, Question, QuestionOption, ExamAttempt, Answer, EventLog, ExamRegistration

admin.site.register(Exam)
admin.site.register(Question)
admin.site.register(QuestionOption)
admin.site.register(ExamAttempt)
admin.site.register(Answer)
admin.site.register(EventLog)
admin.site.register(ExamRegistration)
