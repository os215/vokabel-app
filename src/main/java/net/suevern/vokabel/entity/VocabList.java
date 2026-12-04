package net.suevern.vokabel.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "vocab_list")
public class VocabList {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String ownerEmail;

    @OneToMany(mappedBy = "vocabList", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<VocabWord> words = new ArrayList<>();

    @OneToMany(mappedBy = "vocabList", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonIgnore
    private List<ListComment> comments = new ArrayList<>();

    /**
     * Whether other users may see the list. Null (lists created before this flag existed) counts as published.
     */
    private Boolean published;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    public VocabList() {}

    public VocabList(String name, String ownerEmail) {
        this.name = name;
        this.ownerEmail = ownerEmail;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
        this.updatedAt = LocalDateTime.now();
    }

    public String getOwnerEmail() {
        return ownerEmail;
    }

    public void setOwnerEmail(String ownerEmail) {
        this.ownerEmail = ownerEmail;
    }

    public List<VocabWord> getWords() {
        return words;
    }

    public void setWords(List<VocabWord> words) {
        this.words = words;
    }

    public boolean isPublished() {
        return published == null || published;
    }

    public void setPublished(boolean published) {
        this.published = published;
    }

    public List<ListComment> getComments() {
        return comments;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
