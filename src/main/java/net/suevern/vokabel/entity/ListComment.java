package net.suevern.vokabel.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * A note ("Anmerkung") a user sends about a vocabulary list.
 * Visible to the list owner, POWERUSERs and the author.
 */
@Entity
@Table(name = "list_comment")
public class ListComment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "vocab_list_id", nullable = false)
    @JsonIgnore
    private VocabList vocabList;

    @Column(nullable = false)
    private String authorEmail;

    @Column(nullable = false, length = 2000)
    private String text;

    @Column(nullable = false)
    private boolean done = false;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    public ListComment() {}

    public ListComment(VocabList vocabList, String authorEmail, String text) {
        this.vocabList = vocabList;
        this.authorEmail = authorEmail;
        this.text = text;
    }

    public Long getId() {
        return id;
    }

    public VocabList getVocabList() {
        return vocabList;
    }

    public Long getListId() {
        return vocabList != null ? vocabList.getId() : null;
    }

    public String getListName() {
        return vocabList != null ? vocabList.getName() : null;
    }

    public String getListOwnerEmail() {
        return vocabList != null ? vocabList.getOwnerEmail() : null;
    }

    public String getAuthorEmail() {
        return authorEmail;
    }

    public String getText() {
        return text;
    }

    public void setText(String text) {
        this.text = text;
        this.updatedAt = LocalDateTime.now();
    }

    public boolean isDone() {
        return done;
    }

    public void setDone(boolean done) {
        this.done = done;
        this.updatedAt = LocalDateTime.now();
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
