import type { ReactNode } from 'react';
import type { Actor, Director } from '../../../engine';
import { personName } from '../game/format';
import { Photo } from './art';

type Person = Actor | Director;
export type TapeRow = [ReactNode, string, ReactNode];

/** Two columns of figures with the label between them. */
export function Tape({ rows }: { rows: TapeRow[] }) {
  return <table className="tape"><tbody>{rows.map(([a, k, b]) => <tr key={k}><td>{a}</td><td className="k">{k}</td><td>{b}</td></tr>)}</tbody></table>;
}

/** One side of a head to head. A film with no star name shows its poster instead. */
export interface Corner { title: string; studio: string; star?: Person; poster?: ReactNode }

/** The head to head: opening weekends only. Rival costs stay hidden, so there is no budget row. */
export function FightBanner({ kick, us, them, rows, year, children }: { kick: string; us: Corner; them?: Corner; rows: TapeRow[]; year: number; children?: ReactNode }) {
  return (
    <section className="fight" aria-label={kick}>
      <div className="side">{us.star || !us.poster ? <Photo person={us.star} year={year} /> : us.poster}{us.star && <b>{personName(us.star)}</b>}</div>
      <div className="mid">
        <div className="kick">{kick}</div>
        <div className="titles">
          <h1 className="us">{us.title}<small>{us.studio}</small></h1><span className="vs">{them ? 'VS' : ''}</span>
          <div className="them"><h1>{them?.title ?? 'The field'}<small>{them?.studio ?? 'Nobody dated a film against us'}</small></h1></div>
        </div>
        <Tape rows={rows} />
        {children && <div className="acts">{children}</div>}
      </div>
      <div className="side away">{them ? <>{them.star || !them.poster ? <Photo person={them.star} year={year} /> : them.poster}{them.star && <b>{personName(them.star)}</b>}</> : <span className="photo none">No challenger</span>}</div>
    </section>
  );
}

/** A record: one large photo, the number, and who held it before. */
export function RecordBanner({ kick, title, figure, star, year, children }: { kick: string; title: string; figure: string; star?: Person; year: number; children?: ReactNode }) {
  return (
    <section className="fight solo" aria-label={kick}>
      <div className="side"><Photo person={star} year={year} />{star && <b>{personName(star)}</b>}</div>
      <div className="mid">
        <div className="kick">{kick}</div>
        <div className="titles" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}><h1>{title}</h1><span className="huge">{figure}</span></div>
        {children && <p>{children}</p>}
      </div>
    </section>
  );
}
