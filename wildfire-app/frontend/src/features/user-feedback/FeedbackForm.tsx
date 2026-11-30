import { useDocumentTitle } from "@/hooks/use-document-title";
import { useTranslation } from "@/i18n";
import {
  CategorySection,
  ImageUploadSection,
  MessageSection,
  RatingSection,
  SubjectSection,
  SubmitSection,
} from "./FeedbackFormSections";
import { Snackbar, SuccessScreen } from "./FeedbackFormPresenters";
import { MyFeedbackHistory } from "./MyFeedbackHistory";
import { useFeedbackForm } from "./useFeedbackForm";
import { BackButton } from "@/components/ui/BackButton";

export const FeedbackComponent: React.FC = () => {
  const { t } = useTranslation();
  useDocumentTitle(t("feedback.title"));

  const form = useFeedbackForm(t);

  if (form.submitted) {
    return <SuccessScreen t={t} />;
  }

  return (
    <div className="max-w-3xl mx-auto p-6 bg-background text-foreground">
      {/* page header */}
      <div className="md-rise mb-6">
        <BackButton className="mb-2" />
        <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">{t("feedback.title")}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("feedback.subtitle")}</p>
      </div>

      {form.user?.id && <MyFeedbackHistory userId={String(form.user.id)} refreshTrigger={form.historyRefresh} />}

      <form onSubmit={form.handleSubmit} className="md-rise space-y-4" style={{ animationDelay: "120ms" }}>
        <CategorySection
          value={form.feedbackData.category}
          onChange={(value) => form.updateField("category", value)}
          t={t}
        />

        <SubjectSection
          value={form.feedbackData.subject}
          onChange={(value) => form.updateField("subject", value)}
          t={t}
        />

        <MessageSection
          value={form.feedbackData.message}
          tab={form.messageTab}
          textareaRef={form.textareaRef}
          onTabChange={form.setMessageTab}
          onChange={(value) => form.updateField("message", value)}
          onKeyDown={form.handleKeyDown}
          insertMarkdown={form.insertMarkdown}
          insertBlock={form.insertBlock}
          t={t}
        />

        <ImageUploadSection
          feedbackData={form.feedbackData}
          imagePreviews={form.imagePreviews}
          isDragging={form.isDragging}
          fileInputRef={form.fileInputRef}
          onFileInputChange={form.handleFileInputChange}
          onDrop={form.handleDrop}
          onDragOver={form.handleDragOver}
          onDragLeave={form.handleDragLeave}
          onRemoveImage={form.removeImage}
          t={t}
        />

        <RatingSection
          value={form.feedbackData.rating}
          onChange={(value) => form.updateField("rating", value)}
          t={t}
        />

        <SubmitSection loading={form.loading} disabled={!form.isFormValid} t={t} />
      </form>

      <Snackbar {...form.snackbar} onClose={form.closeSnackbar} />
    </div>
  );
};

