// The rules announce what happened as small messages ("events"): a hit, a death, a wall breaking. The screen turns them
// into sounds and sparks; online, the server sends them to every phone. They're cleared at the start of every tick.
export const emit = (m, type, data) => { data.type = type; m.events.push(data); };
