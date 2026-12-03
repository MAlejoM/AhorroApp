export interface DomainEvent {
  readonly eventName: string;
  readonly occurredAt: Date;
  readonly aggregateId: string;
}

export abstract class Entity<TProps> {
  public readonly id: string;
  protected props: TProps;
  private domainEvents: DomainEvent[] = [];

  protected constructor(id: string, props: TProps) {
    this.id = id;
    this.props = props;
  }

  public equals(other?: Entity<TProps>): boolean {
    if (!other) return false;
    if (this === other) return true;
    return this.id === other.id;
  }

  protected addDomainEvent(event: DomainEvent): void {
    this.domainEvents.push(event);
  }

  public pullDomainEvents(): DomainEvent[] {
    const events = [...this.domainEvents];
    this.domainEvents = [];
    return events;
  }
}
