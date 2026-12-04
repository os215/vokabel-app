package net.suevern.vokabel.repository;

import net.suevern.vokabel.entity.ListComment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface ListCommentRepository extends JpaRepository<ListComment, Long> {
    List<ListComment> findByVocabListIdOrderByCreatedAtDesc(Long listId);
    List<ListComment> findAllByOrderByCreatedAtDesc();
}
