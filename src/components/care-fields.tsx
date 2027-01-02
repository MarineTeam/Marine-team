"use client";

import { COMMUNION_CHOICES, SITUATION_LABELS, VISIT_CHOICES, type CareSituation } from "@/lib/pastoral";

export type CareFields = {
  situation: CareSituation;
  startedOn: string;
  whereToVisit: string;
  forVisitors: string;
  visitEveryDays: number;
  communionEveryDays: number | null;
  bereavementOn: string;
  rota: string[];
};

export const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";

/** What the care team sees and how visits run: shared by putting somebody on the list and changing it. */
export function CareFieldsEditor({
  value,
  onChange,
  team,
}: {
  value: CareFields;
  onChange: (next: CareFields) => void;
  team: { id: string; name: string }[];
}) {
  const set = (patch: Partial<CareFields>) => onChange({ ...value, ...patch });
  const toggle = (id: string, on: boolean) => set({ rota: on ? [...value.rota, id] : value.rota.filter((member) => member !== id) });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-sec">Situation</span>
          <select value={value.situation} onChange={(event) => set({ situation: event.target.value as CareSituation })} className={field}>
            {(Object.keys(SITUATION_LABELS) as CareSituation[]).map((situation) => (
              <option key={situation} value={situation}>
                {SITUATION_LABELS[situation]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sec">On the list from</span>
          <input type="date" required value={value.startedOn} onChange={(event) => set({ startedOn: event.target.value })} className={field} />
        </label>
        {value.situation === "BEREAVED" && (
          <label className="block text-sm sm:col-span-2">
            <span className="text-sec">Date of the death</span>
            <input type="date" required value={value.bereavementOn} onChange={(event) => set({ bereavementOn: event.target.value })} className={field} />
            <span className="mt-1 block text-xs text-ter">The care team and you are reminded a month, six months and a year on.</span>
          </label>
        )}
      </div>
      <label className="block text-sm">
        <span className="text-sec">Where to visit</span>
        <input
          value={value.whereToVisit}
          onChange={(event) => set({ whereToVisit: event.target.value })}
          placeholder="Ward 7, St Mary's. Visiting 2–4pm."
          className={field}
        />
        <span className="mt-1 block text-xs text-ter">Their household&apos;s address is shown as well, if there is one.</span>
      </label>
      <label className="block text-sm">
        <span className="text-sec">What visitors should know</span>
        <textarea
          value={value.forVisitors}
          onChange={(event) => set({ forVisitors: event.target.value })}
          rows={3}
          placeholder="Hard of hearing — knock loudly. Loves to talk about the garden."
          className={field}
        />
        <span className="mt-1 block text-xs text-ter">The whole care team reads this. Keep the reasons for your notes.</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-sec">Visits</span>
          <select value={value.visitEveryDays} onChange={(event) => set({ visitEveryDays: Number(event.target.value) })} className={field}>
            {VISIT_CHOICES.map((choice) => (
              <option key={choice.days} value={choice.days}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sec">Home communion</span>
          <select
            value={value.communionEveryDays ?? ""}
            onChange={(event) => set({ communionEveryDays: event.target.value ? Number(event.target.value) : null })}
            className={field}
          >
            <option value="">No</option>
            {COMMUNION_CHOICES.map((choice) => (
              <option key={choice.days} value={choice.days}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="space-y-1.5">
        <legend className="text-sm text-sec">Who visits, in turn</legend>
        {team.length === 0 && <p className="text-sm text-sec">Nobody is on the care team yet. Give people “Visit for the care team” under Permissions.</p>}
        {team.map((member) => {
          const at = value.rota.indexOf(member.id);
          return (
            <label key={member.id} className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={at >= 0} onChange={(event) => toggle(member.id, event.target.checked)} className="size-4" />
              {member.name}
              {at >= 0 && <span className="rounded bg-chip px-1.5 text-xs text-sec">{at + 1}</span>}
            </label>
          );
        })}
        {team.length > 0 && <p className="text-xs text-ter">Turns go in the order you tick them, round and round.</p>}
      </fieldset>
    </div>
  );
}

export function fieldsPayload(value: CareFields) {
  return {
    situation: value.situation,
    startedOn: value.startedOn,
    whereToVisit: value.whereToVisit,
    forVisitors: value.forVisitors,
    visitEveryDays: value.visitEveryDays,
    communionEveryDays: value.communionEveryDays,
    bereavementOn: value.situation === "BEREAVED" || value.bereavementOn ? value.bereavementOn || null : null,
    rota: value.rota,
  };
}
