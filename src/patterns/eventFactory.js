/**
 * DESIGN PATTERN 2: FACTORY PATTERN (Creational)
 * ----------------------------------------------
 * Purpose:
 *   Encapsulates the creation of specialized campus event objects
 *   (Workshop, Seminar, Cultural) behind a unified `EventFactory.createEvent()` API.
 *
 * Why Factory here?
 *   - Each event category has its own domain defaults (recommended seat cap,
 *     required campus resources, certificate flag, and UI metadata).
 *   - Calling code (EventService) does not need conditional `if/else` blocks
 *     or direct coupling to concrete event subclasses.
 *   - Adding a new event type (e.g., Sports or Hackathon) only requires adding
 *     a subclass and registering it in the factory.
 */

class CampusEvent {
  constructor({
    title,
    description,
    type,
    event_date,
    start_time,
    end_time,
    seat_limit,
    venue_id = null,
    organizer_id = null,
    metadata = {},
  }) {
    if (!title || !title.trim()) {
      throw new Error('Event title is required');
    }
    if (!description || !description.trim()) {
      throw new Error('Event description is required');
    }
    if (!event_date || !start_time || !end_time) {
      throw new Error('Event date, start_time, and end_time are required');
    }
    if (start_time >= end_time) {
      throw new Error('Event end_time must be after start_time');
    }

    this.title = title.trim();
    this.description = description.trim();
    this.type = type;
    this.event_date = event_date;
    this.start_time = start_time;
    this.end_time = end_time;
    this.seat_limit = Number(seat_limit);
    this.venue_id = venue_id ? Number(venue_id) : null;
    this.organizer_id = organizer_id ? Number(organizer_id) : null;
    this.metadata = metadata;
  }

  /**
   * Serializes the event instance into a plain database-ready record.
   */
  toRecord() {
    return {
      title: this.title,
      description: this.description,
      type: this.type,
      event_date: this.event_date,
      start_time: this.start_time,
      end_time: this.end_time,
      seat_limit: this.seat_limit,
      venue_id: this.venue_id,
      organizer_id: this.organizer_id,
      metadata: JSON.stringify(this.metadata),
    };
  }
}

class WorkshopEvent extends CampusEvent {
  constructor(data) {
    super({
      ...data,
      type: 'Workshop',
      seat_limit: data.seat_limit || 35,
      metadata: {
        category: 'Hands-On Workshop',
        certificateProvided: true,
        requiresMaterials: true,
        recommendedResources: ['Projector', 'Workstations', 'Whiteboard'],
        badgeColor: '#2563eb',
        ...(data.metadata || {}),
      },
    });
  }
}

class SeminarEvent extends CampusEvent {
  constructor(data) {
    super({
      ...data,
      type: 'Seminar',
      seat_limit: data.seat_limit || 80,
      metadata: {
        category: 'Academic Seminar',
        certificateProvided: false,
        qaSessionIncluded: true,
        recommendedResources: ['Podium', 'Mic System', 'Projector'],
        badgeColor: '#7c3aed',
        ...(data.metadata || {}),
      },
    });
  }
}

class CulturalEvent extends CampusEvent {
  constructor(data) {
    super({
      ...data,
      type: 'Cultural',
      seat_limit: data.seat_limit || 200,
      metadata: {
        category: 'Campus Cultural Program',
        certificateProvided: false,
        stageRequired: true,
        recommendedResources: ['Stage', 'Sound System', 'Lighting'],
        badgeColor: '#db2777',
        ...(data.metadata || {}),
      },
    });
  }
}

class EventFactory {
  static SUPPORTED_TYPES = ['Workshop', 'Seminar', 'Cultural'];

  /**
   * Factory Method: Instantiates the concrete CampusEvent subclass for `type`.
   * @param {string} type One of 'Workshop', 'Seminar', 'Cultural'
   * @param {Object} eventData Event properties
   * @returns {CampusEvent}
   */
  static createEvent(type, eventData) {
    if (!type || typeof type !== 'string') {
      throw new Error('Event type is required (Workshop, Seminar, or Cultural)');
    }

    const normalized = type.trim().toLowerCase();

    switch (normalized) {
      case 'workshop':
        return new WorkshopEvent(eventData);
      case 'seminar':
        return new SeminarEvent(eventData);
      case 'cultural':
        return new CulturalEvent(eventData);
      default:
        throw new Error(
          `Unsupported event type "${type}". Allowed types: ${EventFactory.SUPPORTED_TYPES.join(', ')}`
        );
    }
  }
}

module.exports = {
  EventFactory,
  CampusEvent,
  WorkshopEvent,
  SeminarEvent,
  CulturalEvent,
};
