import { runFleetSimulation } from './simulator.js'

const report = await runFleetSimulation()
console.log('Northline fleet simulation')
console.log(`Fleet ${report.fleetName} (${report.fleetId})`)
console.log(`Vehicles registered and online: ${report.vehicleCount}`)
console.log(`Offers accepted: ${report.accepted}`)
console.log(`Offers declined: ${report.declined}`)
console.log(`Offers expired: ${report.expired}`)
console.log(`Trips completed: ${report.completed}`)
console.log(`Remote-assist events: ${report.remoteAssists}`)
console.log(`Cleaning claims recorded: ${report.cleaningClaims}`)
console.log(`Support replies: ${report.supportReplies}`)
console.log(`Vehicles still on the matching supply: ${report.supplyCount}`)
