// Plays the game server for replay.rs on another machine, such as the host of
// the virtual machine. Needs no administrator rights.
// Usage: node replay-server.mjs <address of this machine that the other one reaches>
import { createSocket } from 'node:dgram'

const GAME_PORT = 20501
const address = process.argv[2]
if (!address) throw new Error('Pass the address to listen on')

const game = createSocket('udp4')
const relay = createSocket('udp4')
game.bind(GAME_PORT, address)
relay.bind(GAME_PORT + 1, address)

// Two bytes for the port, then the packet. It only goes back to the sender.
relay.on('message', (message, sender) => {
  if (message.length > 2)
    game.send(message.subarray(2), message.readUInt16BE(0), sender.address)
})
relay.on('listening', () => console.log(`Listening on ${address}`))
