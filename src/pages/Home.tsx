import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FundSearch } from '../components/FundPicker';
import { Lines } from '../components/charts';
import { NumberField } from '../components/ui';
import { TOOL_GROUPS } from '../tools';
import { project } from '../lib/finance/planning';
import { inr, inrShort } from '../lib/format';

export default function Home() {
  const navigate = useNavigate();
  const [sip, setSip] = useState(10000);
  const [years, setYears] = useState(15);
  const [rate, setRate] = useState(11);
  const [stepUp, setStepUp] = useState(5);
  const p = project({ lumpsum: 0, sip, annual: rate / 100, years, stepUp: stepUp / 100 });

  return (
    <div className="space-y-10">
      <section className="grid gap-6 xl:grid-cols-[1fr_1.15fr] xl:items-center">
        <div>
          <h1 className="!text-4xl sm:!text-5xl">Look past the one-year return.</h1>
          <p className="mt-4 max-w-xl text-lg text-sub">
            See how an Indian mutual fund behaved through every market it has lived through, test your SIP against real NAVs, and plan what comes next.
          </p>
          <div className="mt-6 max-w-xl">
            <FundSearch onPick={(h) => navigate(`/funds?funds=${h.schemeCode}`)} />
          </div>
          <p className="mt-3 text-sm text-sub">No login. Your portfolio entries stay in this browser.</p>
        </div>
        <div className="panel">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2>What a monthly habit could become</h2>
            <p className="num text-3xl font-semibold text-up">{inrShort(p.value)}</p>
          </div>
          <p className="text-sm text-sub">You put in {inr(p.invested)} over {years} years.</p>
          <Lines height={220} x="year" time={false} area format={inrShort}
            data={p.rows.map((r) => ({ year: `Y${r.year}`, value: r.value, invested: r.invested }))}
            series={[{ key: 'value', name: 'Estimated value' }, { key: 'invested', name: 'Amount invested' }]} />
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <NumberField label="Monthly" suffix="₹" value={sip} onChange={setSip} min={500} max={10000000} step={500} />
            <NumberField label="Years" value={years} onChange={setYears} min={1} max={40} />
            <NumberField label="Return" suffix="% a year" value={rate} onChange={setRate} min={0} max={30} step={0.5} />
            <NumberField label="Step-up" suffix="% a year" value={stepUp} onChange={setStepUp} min={0} max={50} />
          </div>
          <p className="mt-3 text-xs text-sub">An assumed fixed return, before tax and inflation. Actual returns vary and are not guaranteed.</p>
        </div>
      </section>

      {TOOL_GROUPS.map((g) => (
        <section key={g.title}>
          <h2 className="mb-3 text-2xl">{g.title}</h2>
          <ul className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
            {g.tools.map((t) => (
              <li key={t.path} className="border-t border-line">
                <Link to={t.path} className="group flex h-full gap-4 py-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-muted transition-colors group-hover:bg-accent group-hover:text-onaccent">
                    <t.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-semibold">{t.name}</span>
                    <span className="mt-0.5 block text-sm text-sub">{t.blurb}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
