(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./league'), require('./manager'));
  else root.AllStar = factory(root.League, root.Manager);
})(globalThis, function (League, Manager) {
  'use strict';

  function votes(player, line) {
    const games = line?.games || 0;
    const contribution = line ? League.performance(line) : 0;
    return Math.round(Math.max(150, 500 + games * 24 + contribution * (player.role === 'pitcher' ? 23 : 16)));
  }

  const midpoint = games => Math.ceil(games / 2);

  function select(state, data) {
    const split = Math.ceil(data.teams.length / 2);
    const groups = [data.teams.slice(0,split),data.teams.slice(split)];
    const teams = groups.map((clubs,side) => {
      const ids = clubs.map(club => club.id);
      const pool = Object.values(state.players).filter(p => ids.includes(p.team) &&
        (!state.dynasty || p.rosterTier === 'active'));
      const entries = pool.map(p => ({ player:p, votes:votes(p,state.records[p.id]) }))
        .sort((a,b) => Number(Boolean(a.player.injured)) - Number(Boolean(b.player.injured)) || b.votes-a.votes ||
          a.player.id.localeCompare(b.player.id));
      const bats = entries.filter(entry => entry.player.role === 'batter');
      const pitchers = entries.filter(entry => entry.player.role === 'pitcher');
      const used = new Set();
      const lineup = Manager.POSITIONS.map(pos => {
        const available = bats.filter(p => !used.has(p.player.id));
        const picked = available.find(p => p.player.pos === pos) || available[0];
        used.add(picked.player.id);
        return { ...picked, player:{ ...picked.player,pos } };
      });
      const staff = pitchers.slice(0,4);
      return { id:'allstar-' + side, name:side ? '백호 올스타' : '청룡 올스타', short:side ? '백호' : '청룡',
        colors:side ? ['#e06947','#402033'] : ['#3897ed','#132745'], logo:clubs[0].logo, clubs:ids,
        lineup:structuredClone(lineup), staff:structuredClone(staff) };
    });
    return { season:state.season, round:state.round, teams, result:null };
  }

  function createMatch(event, seed) {
    const teams = event.teams.map(t => ({
      ...t, lineup:t.lineup.map(entry => entry.player),
      pitcher:t.staff[0].player, pen:t.staff.slice(1).map(entry => entry.player),
      reliefPlan:{ arms:t.staff.slice(1).map(entry => entry.player),closer:t.staff.at(-1).player }, reliefAtFatigue:true
    }));
    const [away,home] = teams;
    return League.createMatch({ id:'allstar-' + event.season,away:away.id,home:home.id },
      { [away.id]:away,[home.id]:home }, seed,9);
  }

  return { midpoint, votes, select, createMatch };
});
