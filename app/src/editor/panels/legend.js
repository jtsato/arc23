// The legend, with the room it takes.
(Arc23 => {
  const { editor, isPerson, legendItems, legendIconSvg, boxesOf, escapeXml } = Arc23;

  const {
    state,
    $,
    kindLabel,
    t,
  } = editor;

  // The two names would take the room of the legend, whose rows then take types off the toolbar. Auto-arrange is an icon
  // beside the code or on a small screen. Clear positions is one too on a phone, and wherever its name would make the
  // legend taller: this is measured, for it depends on the language, the font and the style. The name stays, unseen
  const fitPositions = () => {
    const width = $('canvas').clientWidth,
      clear = $('auto-arrange').classList,
      legendHeight = icon => {
        clear.toggle('as-icon', icon);
        controlsWidth();
        return $('legend').offsetHeight;
      };
    $('organize').classList.toggle('as-icon', width <= 960);
    const least = legendHeight(true);
    if (width <= 540) return;
    // up to 760 the legend is above the group, and 240 px are for undo and redo with a short legend
    if (legendHeight(false) > least || (width <= 760 && width - $('controls').offsetWidth < 240)) legendHeight(true);
  };

  // the legend ends where the group at the right starts. Rounded up: offsetWidth may round down, over the gap. Only the
  // legend has the width: on the canvas, each measure would look at the style of the whole drawing again
  const controlsWidth = () =>
    $('legend').style.setProperty('--controls-width', Math.ceil($('controls').getBoundingClientRect().width) + 'px');

  // how much room the legend takes at the bottom; the toolbar and the drawing stop before it
  const legendSpace = () => {
    const h = $('legend').hidden ? 12 : $('canvas').clientHeight - $('legend').offsetTop + 8;
    $('canvas').style.setProperty('--legend-space', h + 'px');
    return Math.max(62, h);
  };

  const updateLegend = () => {
    const l = legendItems(state.scene, state.model),
      { look, keepsClear } = state.scene.style.legend,
      present = new Set(boxesOf(state.scene).map(n => n.kind)),
      nameOf = x => (x.key ? t(x.key) : x.name),
      sample = x => {
        if (x.dashed) return `<i class="dashed" style="border-color:${x.color}" aria-hidden="true"></i>`;
        if (look !== 'icons')
          return x.outline
            ? `<i class="outlined" style="background:${x.color};outline-color:${x.outline}"></i>`
            : `<i style="background:${x.color}"></i>`;
        const kind = x.icons[0],
          // the generic icon is named only when the level has a box of that type
          label = present.has(kind) ? kindLabel(kind) : '', name = nameOf(x),
          redundant = !label || label.toLocaleLowerCase() === name.toLocaleLowerCase() || (x.key === 'role.people' && isPerson(kind));
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="color:${x.color}" ${redundant ? 'aria-hidden="true"' : `role="img" aria-label="${escapeXml(label)}"`}>${legendIconSvg(kind, 0, 0, 1)}</svg>`;
      },
      h = l.map(x => `<span>${sample(x)}${escapeXml(nameOf(x))}</span>`).join('');
    $('legend').dataset.look = look;
    $('legend').toggleAttribute('data-keeps-clear', !!keepsClear);
    $('legend').hidden = !l.length;
    if ($('legend-items').innerHTML !== h) $('legend-items').innerHTML = h;
  };

  // on a narrow screen the legend is one row, which scrolls: it fades at a side only while there is more of it there. A
  // fraction of a pixel left by the rounding is not more
  const fadeLegend = () => {
    const l = $('legend-items'),
      rest = l.scrollWidth - l.clientWidth - l.scrollLeft;
    l.classList.toggle('more-before', l.scrollLeft > 1);
    l.classList.toggle('more-after', rest > 1);
  };
  $('legend-items').addEventListener('scroll', fadeLegend);
  new ResizeObserver(fadeLegend).observe($('legend-items'));

  Object.assign(editor, { fitPositions, controlsWidth, legendSpace, updateLegend, fadeLegend });
})(globalThis.Arc23);
