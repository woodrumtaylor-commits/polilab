import { Button, Field, Input } from "@/components/ui";

/** A plain GET form: works without JavaScript and leads to /join/<code>. */
export function JoinCodeForm({ error }: { error?: string }) {
  return (
    <form action="/join" method="get" className="space-y-4">
      <Field label="Course code" htmlFor="code" help="Seven letters and numbers, from your instructor or syllabus." error={error}>
        <Input
          id="code"
          name="code"
          required
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          className="font-mono text-lg tracking-widest uppercase"
        />
      </Field>
      <Button type="submit" className="w-full">
        Continue
      </Button>
    </form>
  );
}
