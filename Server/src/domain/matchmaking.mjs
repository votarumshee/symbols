// Match public queues by experience and established rank, including rated games.
export function matchLevel(d){const xp=d.xp??0;return Math.max(xp<250?0:xp<1000?1:xp<10000?2:xp<50000?3:4,Math.min(4,Math.floor(((d.rank?.index??-1)+1)/4)));}
