package net.suevern.vokabel.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** A school class ("Klasse", e.g. "7Gb 26/27") users choose when signing in. Managed by admins. */
@Entity
@Table(name = "school_class", uniqueConstraints = @UniqueConstraint(columnNames = "name"))
public class SchoolClass {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public SchoolClass() {}

    public SchoolClass(String name) {
        this.name = name;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
