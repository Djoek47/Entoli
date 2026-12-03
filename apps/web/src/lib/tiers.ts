/** The ways to buy Entoli, shown on the website, /pricing and Billing. Client-safe. */
export type TierId = 'entoli' | 'teams';
export type Tier = { id: TierId; name: string; price: string; per: string; tokens: string; points: string[] };

/**
 * One subscription. Layer 1 (menus), Layer 2 (deep) or Layer 3 (full control) is a choice per app, all included.
 * Teams: we do it for you, then the same subscription.
 */
export function tiers(o: { priceUsd: number; tokens: number; teamsFromUsd: number }): Tier[] {
  return [
    { id: 'entoli', name: 'Entoli', price: `$${o.priceUsd}`, per: '/ month', tokens: `${o.tokens.toLocaleString('en-US')} tokens a month`, points: ['Layer 1, 2 or 3, your choice per app', 'Read, interview, map and style', 'Phone preview and sandbox', 'Entoli integrates, ships and merges', 'Or hand it to your coding agent'] },
    { id: 'teams', name: 'Teams · We do it for you', price: `from $${o.teamsFromUsd.toLocaleString('en-US')}`, per: 'once', tokens: 'then the monthly plan', points: ['We interview, integrate and test', 'Shipped to your repository', 'For your whole team'] },
  ];
}
