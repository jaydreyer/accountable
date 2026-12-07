import { useState } from "react";
import { Link } from "react-router";
import { useActivities, useDashboardMetrics, useSave } from "../api/queries";
import { useStages } from "../api/stages";
import type { Activity } from "../api/types";
import { DealForm } from "../components/forms/DealForm";
import { Icon } from "../components/Icon";
import { LateTag } from "../components/LateTag";
import { HeaderBar } from "../components/layout/HeaderBar";
import { StageDot } from "../components/StageChip";
import { useToast } from "../components/Toast";
import { errorMessage } from "../lib/api";
import { addDays, isDueInNextWeek, isOverdue } from "../lib/dates";
import { formatDate, formatMoneyShort, formatPercent, formatShortDate, formatShortDateTime, initials, monthLongLabel } from "../lib/format";
import { useToday } from "../lib/useToday";
import { RevenueLine, SalesFunnel, StageBar, WonLostBars } from "./dashboard/charts";

/** DB7: overdue first (oldest first), then due in the next 7 days (soonest first). */
export function comingUp(activities: Activity[], today: string): { overdue: Activity[]; soon: Activity[] } {
  const open = activities.filter((a) => a.follow_up_date && !a.is_follow_up_done);
  const byDate = (a: Activity, b: Activity) => (a.follow_up_date ?? "").localeCompare(b.follow_up_date ?? "") || a.id.localeCompare(b.id);
  return {
    overdue: open.filter((a) => isOverdue(a.follow_up_date, a.is_follow_up_done, today)).sort(byDate),
    soon: open.filter((a) => isDueInNextWeek(a.follow_up_date, today)).sort(byDate),
  };
}

function RecordLink({ activity }: { activity: Activity }) {
  if (activity.deal_id) return <Link to={`/deals/${activity.deal_id}`}>{activity.deal_name}</Link>;
  if (activity.contact_id) return <Link to={`/contacts/${activity.contact_id}`}>{activity.contact_name}</Link>;
  return null;
}

export function Dashboard() {
  const today = useToday();
  const metrics = useDashboardMetrics(today);
  const followUps = useActivities(`has_open_follow_up=true&follow_up_before=${addDays(today, 8)}`);
  const stages = useStages();
  const save = useSave<Activity>("activities");
  const { show } = useToast();
  const [adding, setAdding] = useState(false);
  const m = metrics.data;
  const upcoming = comingUp(followUps.data ?? [], today);
  const lastMonth = m?.months[m.months.length - 2]?.month;

  return (
    <>
      <HeaderBar title="Dashboard">
        <span className="today num">{formatDate(today)}</span>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} />
          Add deal
        </button>
      </HeaderBar>

      {m && (
        <>
          <section className="hero" aria-label="Headline figures">
            <div>
              <p className="greet">Here's where sales stand today.</p>
              <div className="figs">
                <div className="fig" data-testid="fig-open-pipeline">
                  <div className="l">Open pipeline</div>
                  <div className="v">{formatMoneyShort(m.open_pipeline.value)}</div>
                  <div className="f">{m.open_pipeline.count} open {m.open_pipeline.count === 1 ? "deal" : "deals"}</div>
                </div>
                <div className="fig" data-testid="fig-expected">
                  <div className="l">Expected revenue</div>
                  <div className="v">{formatMoneyShort(m.expected_revenue)}</div>
                  <div className="f">Value × probability of close</div>
                </div>
                <div className="fig" data-testid="fig-revenue-month">
                  <div className="l">Revenue won this month</div>
                  <div className="v">{formatMoneyShort(m.revenue_won_this_month)}</div>
                  <div className="f">
                    {m.revenue_change_pct === null ? (
                      <>Nothing won in {lastMonth ? monthLongLabel(lastMonth).split(" ")[0] : "last month"}</>
                    ) : (
                      <>
                        <span className={m.revenue_change_pct < 0 ? "down" : "up"}>
                          {m.revenue_change_pct > 0 ? "+" : ""}
                          {formatPercent(Math.round(m.revenue_change_pct))}
                        </span>{" "}
                        vs {lastMonth ? monthLongLabel(lastMonth).split(" ")[0] : "last month"}
                      </>
                    )}
                  </div>
                </div>
                <div className="fig" data-testid="fig-deals-won">
                  <div className="l">Deals won this month</div>
                  <div className="v">{m.deals_won_this_month}</div>
                  <div className="f">
                    {m.win_rate_90_days === null ? (
                      "No deals closed in the last 90 days"
                    ) : (
                      <>
                        Win rate <b>{formatPercent(Math.round(m.win_rate_90_days))}</b> over 90 days
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div>
              <div className="chart-head">
                <h2>Revenue won</h2>
                <span>By close date, last 12 months, in USD</span>
              </div>
              <RevenueLine months={m.months} />
            </div>
          </section>

          <section className="row row-3">
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>Sales funnel</h2>
                  <p className="sub">Value of every deal that reached each stage</p>
                </div>
              </div>
              <SalesFunnel funnel={m.funnel} />
            </div>
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>Deals won and lost</h2>
                  <p className="sub">Count by month</p>
                </div>
                <div className="legend">
                  <span className="dot" style={{ background: "var(--sea)" }} />
                  Won
                  <span className="dot" style={{ background: "var(--mist)" }} />
                  Lost
                </div>
              </div>
              <WonLostBars months={m.months} />
            </div>
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>Open pipeline by stage</h2>
                  <p className="sub">Value, with expected revenue</p>
                </div>
              </div>
              <StageBar pipeline={m.pipeline_by_stage} />
              <table className="stage-table" data-testid="stage-table">
                <thead>
                  <tr>
                    <th>Stage</th>
                    <th>Deals</th>
                    <th>Value</th>
                    <th>Expected</th>
                  </tr>
                </thead>
                <tbody>
                  {m.pipeline_by_stage.stages.map((s) => (
                    <tr key={s.stage}>
                      <td>
                        <StageDot stage={s.stage} />
                        {stages.label(s.stage)}
                      </td>
                      <td className="num">{s.deal_count}</td>
                      <td className="num">{formatMoneyShort(s.value)}</td>
                      <td className="num">{formatMoneyShort(s.expected_revenue)}</td>
                    </tr>
                  ))}
                  <tr className="total">
                    <td>Total</td>
                    <td className="num">{m.pipeline_by_stage.total.deal_count}</td>
                    <td className="num">{formatMoneyShort(m.pipeline_by_stage.total.value)}</td>
                    <td className="num">{formatMoneyShort(m.pipeline_by_stage.total.expected_revenue)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="row row-1-1" style={{ alignItems: "start" }}>
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>Follow-ups</h2>
                  <p className="sub">Overdue, then due in the next 7 days</p>
                </div>
              </div>
              {upcoming.overdue.length + upcoming.soon.length === 0 && <p className="empty-line">Nothing due in the next 7 days.</p>}
              <ul className="followups" aria-label="Follow-ups">
                {[...upcoming.overdue, ...upcoming.soon].map((a) => {
                  const overdue = upcoming.overdue.includes(a);
                  return (
                    <li key={a.id} className={overdue ? "overdue" : undefined} data-testid="follow-up">
                      <input
                        type="checkbox"
                        className="check"
                        aria-label={`Mark done: ${a.description}`}
                        checked={false}
                        disabled={save.isPending}
                        onChange={async () => {
                          try {
                            await save.mutateAsync({ id: a.id, body: { is_follow_up_done: true } });
                            show(`Marked done: ${a.description}`);
                          } catch (error) {
                            show(errorMessage(error), "error");
                          }
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="fu-what">{a.description}</div>
                        <div className="fu-on">
                          <RecordLink activity={a} />
                        </div>
                      </div>
                      <span className="avatar" title={a.contact_name ?? undefined} aria-hidden="true">
                        {initials(a.contact_name ?? a.deal_name)}
                      </span>
                      <span className="fu-due num">
                        {overdue && <LateTag label="Overdue" />}
                        {formatShortDate(a.follow_up_date!)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>Recent activity</h2>
                  <p className="sub">Latest 10 across all records</p>
                </div>
              </div>
              {m.recent_activities.length === 0 && <p className="empty-line">Nothing logged yet.</p>}
              <ul className="activity" aria-label="Recent activity">
                {m.recent_activities.map((a) => (
                  <li key={a.id} data-testid="recent-activity">
                    <span className={`act-icon ${a.type}`}>
                      <Icon name={a.type} size={15} />
                    </span>
                    <div className="act-main">
                      <div>{a.description}</div>
                      <RecordLink activity={a} />
                    </div>
                    <span className="act-when num">{formatShortDateTime(a.occurred_at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      )}
      <DealForm open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
