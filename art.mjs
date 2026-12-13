const ART_INK='#29243f', ART_PURPLE='#8662e8', ART_LIGHT='#c6b6ff', ART_WHITE='#fffdf1', ART_GOLD='#ffca54', ART_PEACH='#fc907e', ART_BLUE='#81ccee', ART_MINT='#66cfac'

function pixel(w,h,draw){
  let out=''
  function r(x,y,a,b,c=ART_INK){out+='<rect x="'+x+'" y="'+y+'" width="'+a+'" height="'+b+'" fill="'+c+'"/>'}
  function box(x,y,w,h,c,shadow){
    r(x+1,y,w-2,h);r(x,y+1,w,h-2)
    r(x+1,y+1,w-2,h-2,c)
    if(shadow) r(x+1,y+h-3,w-2,2,shadow)
  }
  function spark(x,y,c=ART_GOLD){r(x+2,y,1,5,c);r(x,y+2,5,1,c);r(x+1,y+1,3,3,c);r(x+2,y+2,1,1,ART_WHITE)}
  draw(r,box,spark)
  return '<svg aria-hidden="true" viewBox="0 0 '+w+' '+h+'" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">'+out+'</svg>'
}

export function catScene(mood='idle',skin='default'){
  return pixel(151,88,(r,b,s)=>{
    // Sunset through the lab window
    b(42,7,90,62,ART_LIGHT,ART_PURPLE)
    r(45,10,84,54);r(46,11,82,52,'#9983f3')
    ;['#b497ff','#d4acfa','#ffb6c5','#ffc291','#ffdc93'].forEach((c,i)=>r(46,20+i*8,82,8,c))
    for(const [x,y] of [[55,17],[118,24],[89,14],[99,28],[72,25]])s(x,y,ART_WHITE)
    for(const [x,y] of [[46,27],[105,34],[71,19]]){
      r(x,y,18,2,'#ffe4ed');r(x+3,y-2,9,2,'#ffe4ed');r(x+7,y-4,4,2,'#ffe4ed')
    }
    r(98,36,11,15,ART_WHITE);r(96,38,15,11,ART_WHITE)
    for(let i=0;i<10;i++){
      const x=46+i*8,y=39+(i*13%11)
      r(x,y,9,63-y,'#7863bd');r(x+4,y-3,1,3,'#7863bd')
      for(let j=y+2;j<61;j+=5)r(x+2,j,3,2,j%2?ART_GOLD:ART_LIGHT)
    }
    r(83,10,4,53);r(84,10,2,53,ART_LIGHT);r(45,32,84,2);r(45,33,84,1,ART_LIGHT)
    // Paper notes and deadlines
    b(32,14,16,15,ART_GOLD,'#ed925a');r(37,12,6,4,ART_PEACH)
    for(let i=0;i<3;i++)r(35,19+3*i,10-2*i,1)
    b(123,35,13,14,'#fff1ae',ART_GOLD);r(126,34,6,3,ART_PEACH);r(129,39,2,5);r(129,45,2,1)
    // Desk and textbooks
    r(5,73,143,3);r(6,76,141,5,'#f6af73');r(6,80,141,2);r(8,82,4,6);r(140,82,4,6)
    r(12,76,107,1,'#ffe19a');r(98,78,32,1,'#be705a')
    for(let i=0;i<4;i++){
      const x=[11,14,10,15][i],y=66-i*7
      b(x,y,29-i,8,[ART_PURPLE,ART_PEACH,ART_BLUE,ART_GOLD][i]);r(x+6,y+2,21-i,4,ART_WHITE);r(x+8,y+4,18-i,1,'#d2c6ce')
      r(x+3,y+2,1,4,ART_WHITE)
    }
    r(19,40,12,2);r(25,38,11,2);r(35,40,2,4);r(19,42,2,3)
    // White cat in a lavender hoodie
    b(52,53,41,21,ART_PURPLE,'#6540c9');r(56,57,28,6,ART_LIGHT)
    const rows=[[0,5,9],[2,4,11],[4,4,13],[6,3,15],[8,3,17],[10,2,19],[12,2,22],[14,1,22],[16,0,22],[18,0,22],[20,0,22],[22,0,22],[24,0,22],[26,1,22],[28,2,22],[30,4,22],[32,8,22],[34,13,22]]
    for(let [y,x,end] of rows){
      if(y>=8)end=22
      for(let side of [0,1]){
        let l=side?44-end:x
        r(48+l,25+y,end-x,2)
        if(y>=2&&y<34){
          let inner=y<10?end-x-4:end-x-2
          r(48+l+(side&&y>=10?0:2),25+y,inner,2,y>=30?'#e4daea':ART_WHITE)
        }
      }
    }
    r(64,33,12,2);r(63,35,14,3,ART_WHITE)
    for(let i=0;i<3;i++){r(55,30+2*i,2+i*2,2,ART_PEACH);r(83-2*i,30+2*i,2+i*2,2,ART_PEACH)}
    const shades = mood==='star' || skin==='star'
    if(shades){
      r(58,41,11,6);r(75,41,11,6);r(69,43,6,2)
      r(60,42,3,2,ART_LIGHT);r(77,42,3,2,ART_LIGHT)
    }else{
      r(63,42,3,6);r(79,42,3,6);r(63,42,1,1,ART_WHITE);r(79,42,1,1,ART_WHITE)
      if(mood==='tired'){
        r(61,48,5,1,'#9482c7');r(78,48,5,1,'#9482c7')
        r(87,36,2,4,ART_BLUE);r(88,35,1,2,ART_WHITE)
      }
    }
    // Unlockable cat skins
    if(skin==='grad'){
      // Academic mortarboard cap + gold tassel
      r(56,22,28,3);r(59,20,22,2);r(63,25,14,4);r(64,25,12,2,'#443a66')
      r(82,24,2,6,ART_GOLD);r(81,30,4,3,ART_GOLD)
    }else if(skin==='goggles'){
      // Lab safety goggles resting on forehead
      r(57,31,26,7);r(59,32,9,5,ART_BLUE);r(72,32,9,5,ART_BLUE)
      r(60,33,3,2,ART_WHITE);r(73,33,3,2,ART_WHITE);r(68,34,4,2,ART_GOLD)
    }else if(skin==='scholar'){
      // Round gold scholarly glasses + star badge
      r(59,41,10,8,ART_GOLD);r(61,42,6,6,ART_WHITE);r(63,42,3,6);r(63,42,1,1,ART_WHITE)
      r(75,41,10,8,ART_GOLD);r(77,42,6,6,ART_WHITE);r(79,42,3,6);r(79,42,1,1,ART_WHITE)
      r(69,44,6,1,ART_GOLD);s(51,20,ART_GOLD)
    }else if(skin==='barista'){
      // Cozy coral beret + stem
      b(58,20,24,9,ART_PEACH,'#d46358');r(69,17,3,3)
      r(124,47,2,4,ART_WHITE);r(130,48,2,3,ART_WHITE)
    }
    r(58,48,5,2,ART_PEACH);r(81,48,5,2,ART_PEACH)
    r(68,49,2,2);r(72,49,2,2);r(76,49,2,2);r(70,51,2,1);r(74,51,2,1)
    r(46,46,8,1);r(45,50,9,1);r(46,51,3,1)
    b(55,64,14,10,ART_WHITE,'#d9d3ec');r(60,70,1,3);r(64,70,1,3)
    // Laptop, tiny cat sticker
    b(64,69,51,6,ART_LIGHT,'#7767b2')
    for(let i=0;i<24;i++){
      const x=81-Math.floor(i/5)
      r(x,47+i,41,1)
      if(i>1&&i<22)r(x+2,47+i,37,1,i===2?'#eeeaff':'#a897ee')
    }
    r(95,58,9,5);r(95,56,2,2);r(102,56,2,2);r(96,59,7,3,ART_WHITE);r(97,60,1,1);r(101,60,1,1)
    b(133,62,9,9,ART_WHITE);r(135,64,5,5,'#ffefd3');b(122,59,15,15,ART_GOLD,'#f48b58')
    r(124,61,11,2);r(126,65,2,3);r(132,65,2,3);r(128,68,4,1)
    r(126,53,2,4,'#9482c7');r(128,50,2,4,'#9482c7');r(131,54,2,3,'#9482c7')
    s(18,24);s(139,22,ART_PURPLE);s(36,34,ART_PURPLE);s(11,35,ART_PEACH)
    if(shades||skin==='grad'){s(51,19,ART_GOLD);s(128,15,ART_GOLD)}
    b(91,0,24,14,ART_WHITE);r(95,14,5,2);r(95,16,2,2);for(let i=0;i<3;i++)r(97+5*i,6,2,2)
  })
}

export function icon(name){
  return pixel(24,24,(r,b,s)=>{
    switch(name){
      case 'money':b(2,6,20,14,ART_MINT,'#439c8a');b(5,3,14,6,ART_GOLD);b(2,8,20,13,ART_MINT,'#439c8a');b(14,11,9,6,ART_GOLD);r(16,13,2,2);r(5,10,6,1,ART_WHITE);break
      case 'kite':r(11,15,1,5);r(8,19,4,1);r(6,20,3,1);r(4,19,3,1);for(let i=0;i<8;i++){r(11-i,1+i,2+i*2,2);r(11-i,15-i,2+i*2,2)}
        for(let i=0;i<6;i++){r(11-i,3+i,1+i,1,ART_GOLD);r(12,3+i,1+i,1,ART_PEACH);r(11-i,14-i,1+i,1,ART_PURPLE);r(12,14-i,1+i,1,ART_LIGHT)}s(17,15);break
      case 'chat':b(2,3,17,13,ART_WHITE);r(5,16,4,2);r(5,18,2,2);b(10,10,13,10,ART_LIGHT);r(18,20,3,2);for(let i=0;i<3;i++)r(5+i*4,7,2,2);r(13,14,7,2);break
      case 'cup':b(13,10,9,8,ART_PEACH);r(15,12,5,4,ART_WHITE);b(3,8,15,13,ART_PEACH,'#ec6865');r(5,10,11,2);r(7,3,2,3);r(10,1,2,3);r(13,4,2,2);break
      case 'bag':b(7,3,10,6,ART_GOLD);b(2,7,20,14,'#f19751','#c46c50');b(2,7,20,8,ART_GOLD);b(10,12,4,5,ART_WHITE);break
      case 'caffeine':
        r(13,1,2,5,ART_PURPLE);b(5,5,14,4,ART_LIGHT);b(6,8,12,14,'#7a4f38','#4e3123')
        r(8,10,3,3,ART_WHITE);r(12,12,3,3,ART_BLUE);r(8,15,4,3,ART_GOLD);break
      case 'openpr':
        r(6,6,2,12);r(16,6,2,7);r(11,12,6,2);r(8,13,4,2)
        b(4,3,6,6,ART_MINT);b(4,15,6,6,ART_PURPLE);b(14,3,6,6,ART_GOLD);s(16,15);break
      case 'pipette':
        b(9,2,6,6,ART_LIGHT);r(10,2,4,2,ART_WHITE)
        r(7,8,10,2);r(5,10,14,3);b(3,12,18,10,ART_WHITE,ART_LIGHT)
        r(5,15,14,5,ART_MINT);r(7,16,3,2,ART_WHITE);r(13,17,2,2,ART_GOLD);s(16,4);break
      case 'glove':
        b(2,7,20,11,ART_BLUE,'#4ea0c8');r(4,9,7,7,ART_WHITE);r(13,9,7,7,ART_WHITE)
        r(5,10,3,2,ART_BLUE);r(14,10,3,2,ART_BLUE);r(10,11,4,2);r(2,11,2,3,ART_GOLD);r(20,11,2,3,ART_GOLD);break
      case 'quote':
        b(2,4,10,16,ART_WHITE,ART_LIGHT);b(12,4,10,16,ART_WHITE,ART_LIGHT)
        r(11,5,2,14);r(4,8,5,2,ART_PURPLE);r(4,12,6,1);r(4,15,5,1)
        r(15,8,5,2,ART_PEACH);r(15,12,5,1);r(15,15,4,1);r(16,2,3,7,ART_GOLD);break
      case 'field':
        b(3,3,15,19,ART_GOLD,'#d99c38');r(6,3,2,19);r(10,7,5,2,ART_WHITE);r(10,11,5,1);r(10,14,4,1)
        b(16,9,5,11,ART_PEACH);r(17,7,3,3,ART_WHITE);r(18,20,2,2);break
      case 'espresso':
        // Rare gold double-shot espresso with lightning bolt
        b(4,7,14,14,ART_GOLD,'#d88c31');b(16,10,6,7,ART_GOLD);r(17,12,3,3,ART_WHITE)
        r(7,9,8,2,ART_INK);r(10,12,4,2,ART_WHITE);r(8,14,5,2,ART_WHITE);r(10,16,3,2,ART_WHITE);s(7,1,ART_GOLD);break
      case 'hamster':
        // Rare gold overflowing backpack
        b(6,2,12,5,ART_GOLD);b(3,6,18,16,ART_PEACH,'#d66258');b(6,12,12,8,ART_GOLD,'#d88c31')
        r(10,8,4,3,ART_WHITE);s(16,2,ART_GOLD);break
      case 'tailor':
        // Rare gold scissors / academic badge
        b(3,3,18,18,ART_GOLD,'#d88c31');r(6,7,12,2,ART_WHITE);r(6,11,9,2,ART_WHITE);r(6,15,7,2,ART_PURPLE);s(15,14,ART_WHITE);break
      case 'studio':
        b(3,5,18,15,ART_WHITE,ART_LIGHT);r(6,9,7,2,ART_PURPLE);r(6,13,11,1);r(6,16,8,1)
        b(14,2,8,8,ART_GOLD);r(17,4,2,4);r(15,6,6,2);break
      default:
        r(4,4,4,6);r(16,4,4,6);r(7,6,3,3);r(14,6,3,3);b(3,8,18,12,ART_WHITE,ART_LIGHT)
        r(5,6,2,4,ART_PEACH);r(17,6,2,4,ART_PEACH);r(7,12,2,3);r(15,12,2,3);r(11,15,2,1)
        r(10,5,2,5);r(7,3,4,3,ART_MINT);r(12,2,5,3,ART_MINT);r(12,5,2,2,ART_MINT)
    }
  })
}
