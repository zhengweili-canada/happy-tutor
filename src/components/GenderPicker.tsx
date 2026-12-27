import { GENDERS, type Gender } from "@/lib/persona";

/** Real radio buttons, so the browser asks for a choice when `required`. */
export function GenderPicker(props: { value?: Gender; onChange: (g: Gender) => void; required?: boolean }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Gender</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {GENDERS.map((g) => (
          <label
            key={g.id}
            className={`relative flex cursor-pointer items-center justify-center rounded-xl border px-2 py-2 text-center text-sm font-semibold has-focus-visible:ring-4 has-focus-visible:ring-sun-100 ${
              props.value === g.id ? "border-sun-400 bg-sun-50" : "border-ink/10 hover:bg-cream"
            }`}
          >
            <input
              type="radio"
              name="gender"
              value={g.id}
              checked={props.value === g.id}
              onChange={() => props.onChange(g.id)}
              required={props.required}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {g.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
