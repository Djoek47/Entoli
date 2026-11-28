/** The three ways to buy Entoli, shown on the website, /pricing and Billing. Client-safe. */
export type TierId = 'l1' | 'l2' | 'teams';
export type Tier = { id: TierId; name: string; price: string; per: string; tokens: string; points: string[] };

export function tiers(o: { l1Usd: number; l2Usd: number; l1Tokens: number; l2Tokens: number; teamsFromUsd: number }): Tier[] {
  return [
    { id: 'l1', name: 'Layer 1 · Skill', price: `$${o.l1Usd}`, per: '/ month', tokens: `${o.l1Tokens.toLocaleString('en-US')} tokens a month`, points: ['Read, interview, map and style', 'Menus answered on the device, no AI cost', 'Phone preview and sandbox', 'Export to your coding agent'] },
    { id: 'l2', name: 'Layer 2 · Skill + integration', price: `$${o.l2Usd}`, per: '/ month', tokens: `${o.l2Tokens.toLocaleString('en-US')} tokens a month`, points: ['Everything in Layer 1', 'Entoli’s AI answers your users', 'Entoli integrates, ships and merges', 'Deeper interview, per feature'] },
    { id: 'teams', name: 'Teams · We do it for you', price: `from $${o.teamsFromUsd.toLocaleString('en-US')}`, per: 'once', tokens: 'then Layer 2', points: ['We interview, integrate and test', 'Shipped to your repository', 'For your whole team'] },
  ];
}
