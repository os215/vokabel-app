package net.suevern.vokabel.testdata;

import net.suevern.vokabel.entity.VocabList;
import net.suevern.vokabel.repository.VocabListRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TestDataSeederTest {

    private final VocabListRepository repository = mock(VocabListRepository.class);
    private final TestDataSeeder seeder = new TestDataSeeder(repository, "Moin");

    @Test
    void insertsTenWordsIntoEmptyDatabase() {
        when(repository.count()).thenReturn(0L);

        assertTrue(seeder.seed());

        ArgumentCaptor<VocabList> captor = ArgumentCaptor.forClass(VocabList.class);
        verify(repository).save(captor.capture());
        VocabList list = captor.getValue();
        assertEquals(TestDataSeeder.LIST_NAME, list.getName());
        assertEquals("Moin", list.getOwnerEmail());
        assertTrue(list.isPublished());
        assertEquals(10, list.getWords().size());
        list.getWords().forEach(w -> {
            assertSame(list, w.getVocabList());
            assertFalse(w.getWord().isBlank());
            assertFalse(w.getTranslation().isBlank());
        });
    }

    @Test
    void doesNothingWhenListsExist() {
        when(repository.count()).thenReturn(3L);

        assertFalse(seeder.seed());

        verify(repository, never()).save(any());
    }
}
