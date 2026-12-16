import { parseArgentinaInputDate, toArgentinaDateKey } from './Dates';
import { ValueObject } from './ValueObject';

export interface DateARProps extends Record<string, unknown> {
  dateKey: string;
  isoInstant: string;
}

export class DateAR extends ValueObject<DateARProps> {
  private constructor(props: DateARProps) {
    super(props);
  }

  public static fromInput(raw: string): DateAR {
    const date = parseArgentinaInputDate(raw);
    return DateAR.fromDate(date);
  }

  public static fromDate(date: Date): DateAR {
    const key = toArgentinaDateKey(date);
    return new DateAR({ dateKey: key, isoInstant: date.toISOString() });
  }

  public get dateKey(): string {
    return this.props.dateKey;
  }

  public toDate(): Date {
    return new Date(this.props.isoInstant);
  }
}
