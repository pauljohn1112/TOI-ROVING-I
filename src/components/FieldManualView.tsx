import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { PWAInstallButton } from '../hooks/usePWA';

interface FieldManualViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const STATUTORY_REFERENCE = [
  {
    code: 'BNS 2023 (Public Safety & Mischief)',
    sections: [
      'Sec 270 — Public nuisance causing common injury, danger, or annoyance.',
      'Sec 279 / 280 — Fouling water of public spring/reservoir or making atmosphere noxious to health.',
      'Sec 281 — Rash driving or riding on a public way endangering human life.',
      'Sec 285 — Causing danger, obstruction, or injury in any public way or line of navigation.',
      'Sec 290 — Negligent conduct in pulling down, repairing, or constructing buildings.',
      'Sec 324 / 326 — Mischief causing loss or damage to public roads, bridges, or infrastructure.',
    ],
  },
  {
    code: 'Motor Vehicles Act (1988 / 2019) & CMVR',
    sections: [
      'Sec 128 / 194C — Prohibition on triple riding / carrying more than one pillion on two-wheelers.',
      'Sec 129 / 194D — Mandatory BIS protective headgear (helmet) for rider and pillion.',
      'Sec 184 — Driving dangerously, signal jumping, wrong-side movement, handheld mobile use.',
      'Sec 194 & CMVR Rule 93 — Overloading commercial carriers or dangerous protruding cargo.',
      'Sec 66 / 192A — Permit breach, including ferrying passengers in goods carriage beds.',
    ],
  },
  {
    code: 'Supreme Court School Bus & CBSE Safety Norms',
    sections: [
      'Golden-yellow paint with prominent "SCHOOL BUS" / "ON SCHOOL DUTY" & contact helpline.',
      'Mandatory horizontal window grills, reliable door locks, first-aid kit & fire extinguisher.',
      'Attendant/warden present during boarding/alighting; zero standing children on doorway steps.',
      'Speed governor & valid fitness/permit display; safe traffic-calmed school gate perimeter.',
    ],
  },
  {
    code: 'Civic Tenders, CPCB Dust Norms & ECI MCC',
    sections: [
      'MoRTH / IRC:35 / IRC:SP:84 — Compaction uniformity, thermoplastic markings, covered RCC drains.',
      'CPCB C&D Waste Rules 2016 — Green dust-containment netting, covered sand/rubble, zero drain dumping.',
      'RPA Sec 127A & ECI MCC — Mandatory printer/publisher imprint line on political posters & zero public-pole defacement.',
    ],
  },
  {
    code: 'Fire & Building Safety (NBC 2016 Part 4 & IS 2190)',
    sections: [
      'IS 2190 — Portable fire extinguishers must be wall-mounted (~1.0–1.5m height), unobstructed, clearly marked, and within refill/hydro-test validity.',
      'NBC 2016 Part 4 Cl. 4.4 — Emergency exits, fire doors, refuge areas, and escape staircases must remain unlocked and free of storage/clutter.',
      'State Fire Services Acts & CEA Safety Regs — Functional sprinklers/hose reels, photoluminescent EXIT signs, and zero exposed wiring near combustibles.',
    ],
  },
];

export const FieldManualView: React.FC<FieldManualViewProps> = ({
  theme,
  onToggleTheme,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Field Setup · Indian Legal Cheat-Sheet · Verification Ethics
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
            Field Manual &amp; Device Setup
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Install this tool onto your phone home screen for one-tap outdoor camera inspections, switch between daylight and night-beat themes, and reference the statutory checklists powering all 12 lenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="card" />
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Switch to Daylight Mode' : 'Switch to Night-Beat Dark Mode'}</span>
          </button>
        </div>
      </div>

      {/* Statutory Reference Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {STATUTORY_REFERENCE.map((group) => (
          <section
            key={group.code}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              {group.code}
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {group.sections.map((sec, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    0{idx + 1}.
                  </span>
                  <span>{sec}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* Newsroom Verification Ethics */}
      <section className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
          Journalistic Corroboration Standards
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Calibrated Decisions probabilities and spatial detections accelerate on-ground verification, highlight overlooked tender clauses, and structure RTI queries—but never replace editorial verification. Always corroborate silent lip/gesture inferences on the record, obtain legal-desk review before publishing BNS 2023 offence allegations, blur minor children’s and patients’ faces, and offer officials/contractors a documented right of reply.
        </p>
      </section>
    </div>
  );
};
