const { NumberField, SchemaField, StringField } = foundry.data.fields;

/** Bear or Criminal. `max` is stored so token bars can show the stat out of 6. */
function stat(initial) {
  return new SchemaField({
    value: new NumberField({ required: true, nullable: false, integer: true, min: 0, max: 6, initial }),
    max: new NumberField({ required: true, nullable: false, integer: true, initial: 6 })
  });
}

function text() {
  return new StringField({ required: true, blank: true, initial: "" });
}

export class BearData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      descriptor: text(),
      bearType: text(),
      skill: text(),
      role: text(),
      hat: text(),
      bear: stat(3),
      criminal: stat(3),
      stuff: text(),
      notes: text()
    };
  }
}

export class NpcData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      notes: text()
    };
  }
}
