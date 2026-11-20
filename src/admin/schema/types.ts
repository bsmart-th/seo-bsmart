// Shapes that describe what the admin can edit. The definitions are in collections.ts;
// the form (ui/), the checks (validate.ts) and the file store (server/) are all driven by them.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Data = Record<string, any>;

interface BaseField {
  name: string;
  label: string;
  hint?: string;
  /** Fields are required unless marked optional */
  optional?: boolean;
}

export interface TextField extends BaseField {
  type: 'string' | 'text';
  minLength?: number;
  maxLength?: number;
  /** [regular expression, message shown when it does not match] */
  pattern?: [string, string];
  default?: string;
}
export interface NumberField extends BaseField { type: 'number' }
export interface BooleanField extends BaseField { type: 'boolean'; default?: boolean }
export interface DateField extends BaseField { type: 'date'; default?: 'today' }
export interface SelectField extends BaseField { type: 'select'; options: { label: string; value: string }[]; default?: string }
export interface ImageField extends BaseField { type: 'image' }
export interface VideoField extends BaseField { type: 'video' }
export interface RelationField extends BaseField { type: 'relation'; collection: string; multiple?: boolean; max?: number }
export interface ObjectField extends BaseField { type: 'object'; fields: Field[] }
export interface ListField extends BaseField {
  type: 'list';
  /** Rows of several fields… */
  fields?: Field[];
  /** …or rows of a single value */
  item?: TextField;
  min?: number;
  max?: number;
  /** Name of the image field in each row: adds an "upload several photos" button */
  bulkImage?: string;
}
/** The Markdown body of a .md file; always stored under the key "body" */
export interface MarkdownField extends BaseField { type: 'markdown' }

export type Field =
  | TextField | NumberField | BooleanField | DateField | SelectField | ImageField | VideoField
  | RelationField | ObjectField | ListField | MarkdownField;

/** Looks up the label of an entry in another collection, e.g. a service name */
export type Lookup = (collection: string, id: string) => string;

interface Editable {
  name: string;
  label: string;
  description?: string;
  format: 'yaml' | 'markdown';
  fields: Field[];
}

/** A folder with one file per entry */
export interface CollectionDef extends Editable {
  /** Name of one entry, for buttons like "เพิ่มผลงาน" */
  singular: string;
  /** Folder under the project root */
  dir: string;
  /** How a new entry gets its file name: from the clock, typed by the editor, or entries cannot be created */
  create: 'timestamp' | 'typed' | false;
  canDelete: boolean;
  slugHint?: string;
  /**
   * Number field that holds the position of an entry. When set, the list page shows the entries as cards
   * that are dragged into order, and the field itself is not shown in the form.
   */
  orderField?: string;
  /** Page on the site that shows this entry */
  preview?: (id: string) => string;
  /** How an entry appears in the list */
  title: (data: Data, lookup: Lookup) => string;
  sub?: (data: Data, lookup: Lookup) => string;
  thumb?: (data: Data) => string | undefined;
  badges?: (data: Data) => string[];
  sort: (a: Data, b: Data) => number;
}

/** A single settings file */
export interface SingletonDef extends Editable {
  file: string;
  preview?: string;
}

export interface Entry {
  id: string;
  data: Data;
}
