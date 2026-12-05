// Only normalized, explicitly attested review properties may drive a legal threshold.
export async function readElements(api, model, IFC) {
  const elements = [];
  for (const [kind, code] of [
    ["room", IFC.IFCSPACE],
    ["stair", IFC.IFCSTAIRFLIGHT],
  ]) {
    const ids = api.GetLineIDsWithType(model, code);
    for (let i = 0; i < ids.size(); i++) {
      const id = ids.get(i),
        line = api.GetLine(model, id),
        props = {};
      const sets = await api.properties.getPropertySets(model, id, true);
      for (const p of sets)
        if (p.Name?.value === "Kijun_Review")
          for (const v of p.HasProperties ?? []) {
            const value = v.NominalValue?.value;
            if (value !== undefined && value !== null)
              props[v.Name.value] = value;
          }
      elements.push({
        id,
        name: line.LongName?.value || line.Name?.value || `#${id}`,
        type: kind,
        props,
      });
    }
  }
  return elements;
}
