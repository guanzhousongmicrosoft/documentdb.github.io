import { places, type Place } from "./places";
import { useEarlyChoice } from "./useEarlyChoice";

type Props = {
  value: Place;
  onChange: (place: Place) => void;
  /** Told of a place that was chosen before the page had started */
  onEarlyChoice: (place: Place) => void;
};

/** One question, five answers */
export default function PlaceList({ value, onChange, onEarlyChoice }: Props) {
  const group = useEarlyChoice(value, (early) => onEarlyChoice(early as Place));
  return (
    <fieldset ref={group} className="min-w-0 max-w-[27rem] noscript:hidden">
      <legend className="t-heading">Where will it run?</legend>
      <div className="-mx-3 mt-4 sm:-mx-4">
        {places.map(({ id, name, when }) => (
          <label
            key={id}
            className="grid cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 rounded-lg px-3 py-2.5 sm:px-4 transition-colors duration-150 has-checked:bg-soft has-focus-visible:outline-2 has-focus-visible:outline-accent hover:not-has-checked:bg-sunken"
          >
            <input
              type="radio"
              name="place"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="mt-[0.1875rem] size-5 accent-accent outline-none"
            />
            <span>
              <span className="block font-semibold">{name}</span>
              <span className="block text-[0.9375rem] leading-snug text-ink-2">{when}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
