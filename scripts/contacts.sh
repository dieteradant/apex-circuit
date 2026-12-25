#!/bin/zsh
# Usage: contacts.sh [seeds] [jobs]  — touches between rivals in 12-car races on all 16 layouts. EACH=1 lists every race, BLIND=1 makes one car ignore the others
O=$(mktemp -d); J=${2:-4}
npx esbuild scripts/contacts.ts --bundle --platform=node --format=esm --outfile=$O/contacts.mjs --log-level=error || exit 1
seq 0 $((J-1)) | xargs -P $J -I{} sh -c "node $O/contacts.mjs {} $J ${1:-1} > $O/{}.out"
cat $O/*.out | node -e '
const r=require("fs").readFileSync(0,"utf8").trim().split("\n").map(JSON.parse),k=Object.keys(r[0]).filter(x=>typeof r[0][x]=="number"&&x!="seed");
if(process.env.EACH)for(const x of r)console.log(x.name.padEnd(42),"touches",x.touches,"hard",x.hard,"passes",x.passes,"off",x.off.toFixed(0),"resets",x.resets,"fin",x.finished);
const t={};for(const x of k)t[x]=x=="worst"?Math.max(...r.map(q=>q[x])):r.reduce((a,q)=>a+q[x],0);t.time/=r.length;
console.log("races",r.length,"per race: touches",(t.touches/r.length).toFixed(1),"hard",(t.hard/r.length).toFixed(1),"passes",(t.passes/r.length).toFixed(1));console.log(Object.entries(t).map(([a,b])=>a+" "+(+b.toFixed(2))).join("  "));'
rm -rf $O
