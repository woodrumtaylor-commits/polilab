import { ButtonLink, EmptyState, PageContainer } from "@/components/ui";

export default function StudentNotFound() {
  return (
    <PageContainer>
      <EmptyState title="We could not find that page" action={<ButtonLink href="/student">Go to my courses</ButtonLink>}>
        The link may be wrong, or your instructor may have taken the assignment down for now.
      </EmptyState>
    </PageContainer>
  );
}
