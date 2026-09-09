import { TRAINER } from '../data/clients';
import { getExercise } from '../data/exercises';
import type { ClientHistory } from './history';
import { ASYMMETRY_FLAG_PCT, balanceAsymmetryPct, waistToHeight } from './benchmarks';
import type { Alert, Client, ClientAnalytics, DraftMessage } from './types';

/**
 * Alerts and drafted messages.
 *
 * Both are generated from the client's actual numbers, and the drafts are
 * deliberately left as drafts — a coach edits and sends. Fully automatic
 * outbound messaging is what makes these products feel like spam, and it is the
 * fastest way to lose the trust the software is supposed to build.
 */

export function buildAlerts(
  clients: Client[],
  histories: Record<string, ClientHistory>,
  analytics: Record<string, ClientAnalytics>,
): Alert[] {
  const alerts: Alert[] = [];

  for (const client of clients) {
    const a = analytics[client.id];
    const h = histories[client.id];
    if (!a || !h) continue;

    const screen = client.screening;
    const flagged =
      screen.cardiacHistory ||
      screen.chestPain ||
      screen.dizziness ||
      screen.bloodPressureMeds ||
      screen.boneJointIssue ||
      screen.pregnancy ||
      screen.otherReason;

    if (flagged && !screen.cleared) {
      alerts.push({
        id: `al_screen_${client.id}`,
        clientId: client.id,
        kind: 'screening',
        severity: 'high',
        title: 'Program generation blocked — screening not cleared',
        detail: `${client.name} answered yes to ${[
          screen.chestPain && 'chest pain during activity',
          screen.cardiacHistory && 'a heart condition',
          screen.dizziness && 'dizziness or loss of balance',
          screen.bloodPressureMeds && 'blood pressure medication',
          screen.boneJointIssue && 'a bone or joint problem',
        ]
          .filter(Boolean)
          .join(', ')}. No program has been generated and none will be until you record clearance.`,
        action: 'Request medical clearance',
      });
    }

    if (a.churnRisk >= 55) {
      alerts.push({
        id: `al_churn_${client.id}`,
        clientId: client.id,
        kind: 'churn',
        severity: a.churnRisk >= 70 ? 'high' : 'medium',
        title: `Churn risk ${a.churnRisk}%`,
        detail: a.churnReasons.join(' · '),
        action: 'Send a re-engagement message',
      });
    }

    /* Benchmarks. A left/right balance gap is worth a movement screen long
     * before it is worth a diagnosis, so this is a nudge, not a red banner. */
    const latest = h.measurements[h.measurements.length - 1];
    if (latest) {
      const gap = balanceAsymmetryPct(latest);
      if (gap >= ASYMMETRY_FLAG_PCT) {
        alerts.push({
          id: `al_balance_${client.id}`,
          clientId: client.id,
          kind: 'benchmark',
          severity: gap >= 25 ? 'medium' : 'low',
          title: `Balance gap ${Math.round(gap)}% between legs`,
          detail: `Single-leg stance came in at ${latest.balanceLSec}s left and ${latest.balanceRSec}s right. A gap above ${ASYMMETRY_FLAG_PCT}% of the better leg is worth a screen before unilateral work gets heavier.`,
          action: 'Add a single-leg screen to the next session',
        });
      }
      const whtr = waistToHeight(client, latest);
      if (whtr >= 0.5 && client.goal === 'fat-loss') {
        alerts.push({
          id: `al_whtr_${client.id}`,
          clientId: client.id,
          kind: 'benchmark',
          severity: 'low',
          title: `Waist-to-height ${whtr.toFixed(2)}`,
          detail: 'Above the 0.5 boundary that most guidance uses. The direction of travel is the useful part, not the number.',
          action: 'Show the benchmark trend at the next check-in',
        });
      }
    }

    if (a.needsDeload) {
      alerts.push({
        id: `al_deload_${client.id}`,
        clientId: client.id,
        kind: 'deload',
        severity: 'medium',
        title: 'Fatigue is outrunning progress',
        detail: `Average RPE is climbing while loads have stopped moving${
          a.plateaus.length ? ` on ${a.plateaus.map((p) => getExercise(p.exerciseId).name).join(', ')}` : ''
        }. A deload week now is cheaper than a missed month.`,
        action: 'Insert a deload week',
      });
    }

    for (const p of a.plateaus.slice(0, 1)) {
      alerts.push({
        id: `al_plateau_${client.id}_${p.exerciseId}`,
        clientId: client.id,
        kind: 'plateau',
        severity: 'low',
        title: `${getExercise(p.exerciseId).name} has stalled ${p.weeks} weeks`,
        detail: `Estimated 1RM has not moved. Rotate the movement, change the rep range, or check whether recovery is the real problem.`,
        action: 'Rotate the exercise',
      });
    }

    if (a.blockWeeksRemaining <= 1 && client.screening.cleared) {
      alerts.push({
        id: `al_block_${client.id}`,
        clientId: client.id,
        kind: 'block-end',
        severity: 'medium',
        title: `Block ends ${a.blockWeeksRemaining === 0 ? 'this week' : 'next week'}`,
        detail: `${client.name} finishes ${client.blockName} with ${Math.round(
          a.adherence4wk * 100,
        )}% adherence. The next block should be written before the last session, not after.`,
        action: 'Write the next block',
      });
    }

    if (client.goal === 'fat-loss' && a.estimatedTdee && Math.abs(a.weeklyRateLb - client.targetRateLb) > 0.5) {
      const tooSlow = a.weeklyRateLb > client.targetRateLb;
      alerts.push({
        id: `al_nutrition_${client.id}`,
        clientId: client.id,
        kind: 'nutrition',
        severity: 'low',
        title: `Weight trend is ${tooSlow ? 'behind' : 'ahead of'} target`,
        detail: `Trending ${a.weeklyRateLb > 0 ? '+' : ''}${a.weeklyRateLb} lb/wk against a target of ${
          client.targetRateLb
        } lb/wk. Back-calculated expenditure is about ${a.estimatedTdee} kcal, so the target wants adjusting by roughly ${
          tooSlow ? '-' : '+'
        }${Math.round((Math.abs(a.weeklyRateLb - client.targetRateLb) * 3500) / 7 / 10) * 10} kcal.`,
        action: 'Adjust calorie target',
      });
    }
  }

  const order = { high: 0, medium: 1, low: 2 };
  return alerts.sort((x, y) => order[x.severity] - order[y.severity]);
}

export function buildDrafts(
  clients: Client[],
  histories: Record<string, ClientHistory>,
  analytics: Record<string, ClientAnalytics>,
): DraftMessage[] {
  const drafts: DraftMessage[] = [];
  const sign = `\n\n— ${TRAINER.name}, ${TRAINER.businessName}`;

  for (const client of clients) {
    const a = analytics[client.id];
    const h = histories[client.id];
    if (!a || !h) continue;
    const first = client.name.split(' ')[0];

    if (a.churnRisk >= 55) {
      const neverStarted = a.lastLoggedDaysAgo === null;
      drafts.push({
        id: `dr_churn_${client.id}`,
        clientId: client.id,
        reason: neverStarted
          ? `Never logged a session · churn risk ${a.churnRisk}%`
          : `Quiet ${a.lastLoggedDaysAgo} days · churn risk ${a.churnRisk}%`,
        subject: neverStarted ? 'Let us get session one on the books' : 'No lecture, just a smaller ask',
        body: neverStarted
          ? `Hey ${first} — you are signed up but we have not got a first session in yet, and that first one is ` +
            `the hardest part of the whole thing.\n\n` +
            `Two options: I can walk you through it in person so nothing is guesswork, or I can cut week one ` +
            `down to two 20-minute sessions so it barely dents your schedule.\n\n` +
            `Which sounds more doable? Reply with a day and I will put it on the calendar.` +
            sign
          : `Hey ${first} — noticed it has been ${a.lastLoggedDaysAgo} days. Life happens, and I am not going to ` +
            `pretend a missed stretch matters more than what you do next.\n\n` +
            `I cut this week down to two 25-minute sessions instead of three full ones. Same movements, half the ` +
            `commitment. If even that is too much right now, tell me what the real constraint is and I will build ` +
            `around it — that is the job.\n\n` +
            `Want me to move your sessions to a different day or time?` +
            sign,
        status: 'draft',
      });
    }

    if (a.needsDeload) {
      drafts.push({
        id: `dr_deload_${client.id}`,
        clientId: client.id,
        reason: 'RPE climbing, loads flat',
        subject: 'Taking your loads down next week (on purpose)',
        body:
          `${first} — your logs are telling me something. Over the last two weeks your average RPE has climbed to ` +
          `${a.recentAvgRpe} while the bar weight has stopped moving. That is textbook accumulated fatigue, not lost ability.\n\n` +
          `So next week is a deload: same movements, roughly 85% of the load, one less set each. It will feel too easy. ` +
          `That is the point — you should come back into week one of the next block fresher and stronger.\n\n` +
          `Do not add anything back in on your own. Let it work.` +
          sign,
        status: 'draft',
      });
    }

    if (a.blockWeeksRemaining <= 1 && client.screening.cleared && a.adherence4wk >= 0.8) {
      const topPr = a.prs.sort((x, y) => y.value - x.value)[0];
      drafts.push({
        id: `dr_block_${client.id}`,
        clientId: client.id,
        reason: `Block ends this week · ${Math.round(a.adherence4wk * 100)}% adherence`,
        subject: `Block wrap — and what is next`,
        body:
          `${first}, you closed out ${client.blockName} at ${Math.round(a.adherence4wk * 100)}% adherence. ` +
          `That number is the whole reason the rest of this worked.\n\n` +
          (topPr
            ? `Highlight: ${getExercise(topPr.exerciseId).name} estimated 1RM up to ${topPr.value} lb.\n\n`
            : '') +
          `Next block I want to push ${
            client.goal === 'muscle' ? 'volume on your weak points and hold intensity steady' : 'intensity while trimming volume slightly'
          }. I will have it in your app before Monday.\n\n` +
          `Anything you want more or less of?` +
          sign,
        status: 'draft',
      });
    }

    if (client.goal === 'fat-loss' && a.estimatedTdee && Math.abs(a.weeklyRateLb - client.targetRateLb) > 0.5) {
      drafts.push({
        id: `dr_nutrition_${client.id}`,
        clientId: client.id,
        reason: `Trend ${a.weeklyRateLb} lb/wk vs ${client.targetRateLb} target`,
        subject: 'Adjusting your calories off your own data',
        body:
          `${first} — your scale trend over the last month works out to ${a.weeklyRateLb > 0 ? '+' : ''}${a.weeklyRateLb} lb ` +
          `per week. Against what you have been eating, that puts your actual maintenance around ${a.estimatedTdee} calories.\n\n` +
          `That is a real number from your data, not a calculator estimate, and it is why I would rather adjust than guess. ` +
          `I am moving your target so the trend lands closer to ${client.targetRateLb} lb per week.\n\n` +
          `Protein stays at ${client.proteinTargetG} g. That part is not negotiable.` +
          sign,
        status: 'draft',
      });
    }
  }

  return drafts;
}
