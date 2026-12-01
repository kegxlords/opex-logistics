import { admin, user, ok, fail, body, settingsMap } from './_core.js';

const DEFAULT_PRIZES = [30, 50, 65, 90, 125, 180, 250, 300];

function configuredPrizes(value) {
  try {
    const parsed = Array.isArray(value) ? value : JSON.parse(value || 'null');
    if (Array.isArray(parsed) && parsed.length >= 2 && parsed.length <= 16) {
      const strings = parsed.map(amount => String(amount).trim());
      if (strings.every(amount => /^\d+(?:\.\d{1,2})?$/.test(amount))) {
        const prizes = strings.map(Number);
        if (prizes.every(amount => Number.isFinite(amount) && amount > 0 && amount <= 1000000)) return prizes;
      }
    }
  } catch {}
  return DEFAULT_PRIZES;
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

export default async function handler(req, res) {
  try {
    const member = await user(req);
    if (member.impersonated) throw new Error('Spin & Win is unavailable during an administrator member preview.');
    const sb = admin();

    if (req.method === 'GET') {
      const [available, history, eligible, settings] = await Promise.all([
        sb.from('spin_opportunities').select('id,created_at').eq('user_id', member.id)
          .is('spun_at', null).order('created_at', { ascending: true }).limit(50),
        sb.from('spin_opportunities').select('id,created_at,spun_at,prize_amount,prize_index,prize_options')
          .eq('user_id', member.id).not('spun_at', 'is', null).order('spun_at', { ascending: false }).limit(20),
        sb.from('spin_opportunities').select('id', { count: 'exact', head: true })
          .eq('user_id', member.id).is('spun_at', null),
        settingsMap(sb)
      ]);
      for (const result of [available, history, eligible]) {
        if (result.error) throw new Error(result.error.message);
      }
      return ok(res, {
        prizes: configuredPrizes(settings.spin_prizes),
        eligible_spins: eligible.count || 0,
        opportunities: available.data || [],
        history: history.data || []
      });
    }

    if (req.method === 'POST') {
      const payload = body(req);
      if (payload.action !== 'spin') throw new Error('Unknown Spin & Win action.');
      if (!isUuid(payload.opportunity_id)) throw new Error('Choose one of your available spins.');
      const { data, error } = await sb.rpc('spin_referral_opportunity', {
        p_user: member.id,
        p_opportunity: payload.opportunity_id
      });
      if (error) throw new Error(error.message);
      const result = Array.isArray(data) ? data[0] : data;
      const prizeIndex = Number(result?.prize_index);
      const prizeAmount = Number(result?.prize_amount);
      if (!result || !Array.isArray(result.prizes) || !Number.isInteger(prizeIndex) || prizeIndex < 0
        || prizeIndex >= result.prizes.length || !Number.isFinite(prizeAmount)
        || Number(result.prizes[prizeIndex]) !== prizeAmount) {
        throw new Error('The spin result could not be confirmed. Please refresh and check your history.');
      }
      return ok(res, { result });
    }

    return fail(res, 'Method not allowed.', 405);
  } catch (error) {
    return fail(res, error, /Unauthorized|suspended/.test(error.message) ? 401 : 400);
  }
}
