const text = console.log;

const total = {pairs:0, polynomials:0, paths:0};
function choose(n,k){if(n<0||k<0||k>n)return 0;let c=1;for(let j=1;j<=k;j++)c=c*(n-j+1)/j;return c;}
const example = [];
for(let m=1;m<=3;m++){for(let n=1;n<=7;n++){
 const counts=Array.from({length:n+1},()=>Array(n+1).fill(0));
 function walk(x,y,w) {
   if(x===m*n&&y===n) {
     const k=(w.match(/NE/g)||[]).length;
     const j=(w.match(/NNE/g)||[]).length;
     counts[k][j]++;total.paths++;return;
   }
   if(y<n)walk(x,y+1,w+'N');
   if(x<m*y)walk(x+1,y,w+'E');
 }
 walk(0,0,'');
 for(let k=1;k<=n;k++){
  total.polynomials++;
  for(let j=0;j<=n;j++){
   const count=n===k?Number(j===0):choose(k,j)*choose(n-k-1,j-1);
   if(k*counts[k][j]!==choose(m*n,k-1)*count)throw Error(JSON.stringify({m,n,k,j,counts}));
  }
 }
 if(m===2&&n===5)example.push(counts.slice(1).map(p=>p.filter((x,i)=>x||i<2)));
 total.pairs++;
}}
text({verified:total,example});
