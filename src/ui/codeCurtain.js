// 左侧极光冰晶「极客情书」代码幕布（藏有给田向聪的专属彩蛋）

const CODE_SNIPPET = `
<span class="cm"># Dedicated to 田向聪 · Winter Solstice</span>
<span class="kw">def</span> <span class="fn">wish_for</span>(person=<span class="str">"田向聪"</span>):
    aurora = summon_northern_lights()
    <span class="kw">return</span> starlight.forever(to=person)

<span class="kw">def</span> <span class="fn">meteor_skim</span>(lake, time):
    arc   = spiral_entry(time * <span class="num">0.42</span>)
    touch = ice_ripple(arc.xz, radius=<span class="num">0.18</span>)
    <span class="kw">return</span> wake_stardust(lake, touch)

<span class="kw">def</span> <span class="fn">garland</span>(height, time):
    turn   = <span class="num">18.0</span> * pi * height
    phase  = turn + time * <span class="num">0.35</span>
    radius = (<span class="num">1.0</span> - height) ** <span class="num">1.08</span>
    <span class="kw">return</span> radius * cos(phase), height, radius * sin(phase)

<span class="kw">def</span> <span class="fn">constellation</span>(key=<span class="str">"T·X·C"</span>):
    stars = align_north_sky(key)
    <span class="kw">return</span> weave_silver_orbit(stars)

<span class="kw">def</span> <span class="fn">starlight</span>(angle, time):
    pulse = <span class="num">0.86</span> + <span class="num">0.14</span> * cos(time)
    rays  = abs(cos(<span class="num">4.0</span> * angle))
    <span class="kw">return</span> pulse * (rays ** <span class="num">12.0</span>)

<span class="kw">def</span> <span class="fn">snowflake</span>(index, time, height):
    drift = sin(index + time * <span class="num">0.18</span>)
    fall  = (index - time * <span class="num">0.024</span>) % <span class="num">1.0</span>
    <span class="kw">return</span> drift, height * fall

<span class="kw">def</span> <span class="fn">bloom</span>(distance, radius):
    falloff = distance / radius
    <span class="kw">return</span> exp(-falloff ** <span class="num">2.0</span>)
`.trim();

export function initCodeCurtain() {
  const pre = document.getElementById('code-content');
  if (!pre) return;
  pre.innerHTML = `${CODE_SNIPPET}\n\n${CODE_SNIPPET}`;
}
