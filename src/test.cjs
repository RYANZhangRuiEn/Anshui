const fs=require("node:fs"),assert=require("node:assert/strict"),vm=require("node:vm")
const context=vm.createContext({})
vm.runInContext(fs.readFileSync(__dirname+'/core.js','utf8'),context)
const {analyze,reason,groups,radioIndex}=context
const input=[
"2026-01-01 23:58:00 +0800 Notification Display is turned off",
"2026-01-01 23:58:05 +0800 Sleep Entering Sleep state due to 'Software Sleep' Using AC (Charge:80%)",
"2026-01-01 23:59:05 +0800 DarkWake DarkWake from Deep Idle : due to wifibt Using AC (Charge:80%)",
"2026-01-01 23:59:15 +0800 Sleep Entering Sleep state",
"2026-01-02 00:02:59 +0800 Notification Display is turned on",
"2026-01-02 00:03:00 +0800 Wake Wake from Deep Idle due to pwrbtn Using AC (Charge:81%)"
]
let a=analyze(input.join('\n')).sessions[0]
assert.equal(a.total,300);assert.equal(a.sleep,285);assert.equal(a.wait,5)
assert.equal(a.count,1);assert.equal(a.dark,10);assert.equal(a.full,0)
assert.equal(a.longest,225);assert.equal(a.eff,95)
assert.equal(reason(a.final).title,"电源键")
assert.equal(groups(a,{})[0].id,"radio")
for(const [s,id] of [["reasonWasBluetooth:1","bt"],["Wake reason<E_RX_IP_PACKET:2>","ip"],["Wake reason<E_TKO_NO_RESPONSE:27>","tcp"],["reasonWasBluetooth:0","radio"]]){
 const idx=radioIndex("2026-01-01 23:59:06.113 "+s)
 assert.equal(groups(a,idx)[0].id,id)
}
assert.equal(analyze(input.slice(0,4).join('\n')).sessions.length,0)
let b=analyze([input[0],input[4],"2026-01-02 00:03:00 +0800 Assertions PID 30(bluetoothd) Released PreventUserIdleSystemSleep BTStack 00:05:00 id:123"].join('\n')).sessions[0]
assert.equal(b.sleep,0);assert.equal(b.blocks[0].overlap,299)
if(process.argv[2]){
 let samples=analyze(fs.readFileSync(process.argv[2],"utf8")).sessions
 for(let a of samples){
  assert.equal(a.segs.reduce((s,e)=>s+e.len,0),a.total)
  assert(a.eff>=0&&a.eff<=100)
  assert.equal(groups(a).reduce((s,g)=>s+g.items.length,0),a.count+a.full)
 }
 console.log(samples.length,"sessions checked")
}
console.log("Tests passed")
