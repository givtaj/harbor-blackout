// Shared by the Node host and the browser's solo simulation. Only errors
// originating from a game rule are safe to display to a player.
export class GameError extends Error {}
