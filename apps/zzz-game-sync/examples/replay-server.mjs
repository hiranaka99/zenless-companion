// Plays the game server for replay.rs on another machine, such as the host of
// the virtual machine. Needs no administrator rights. It only answers the
// virtual machine. Use an address that other machines cannot reach, and close
// it afterwards.
// Usage: node replay-server.mjs <address of this machine> <address of the VM>
import { createSocket } from 'node:dgram'
import { isIPv4 } from 'node:net'

const GAME_PORT = 20501
const [own, vm] = process.argv.slice(2)
if (!isIPv4(own ?? '') || !isIPv4(vm ?? '') || own === '0.0.0.0')
  throw new Error('Pass the address to listen on and the address of the VM')

const game = createSocket('udp4')
const relay = createSocket('udp4')
for (const socket of [game, relay])
  socket.on('error', (error) => {
    console.error(error.message)
    process.exit(1)
  })
game.bind(GAME_PORT, own)
relay.bind(GAME_PORT + 1, own)

// Two bytes for the port, then the packet.
relay.on('message', (message, sender) => {
  if (sender.address !== vm || message.length <= 2) return
  const port = message.readUInt16BE(0)
  if (port >= 1024) game.send(message.subarray(2), port, vm)
})
relay.on('listening', () => console.log(`Listening on ${own} for ${vm}`))
