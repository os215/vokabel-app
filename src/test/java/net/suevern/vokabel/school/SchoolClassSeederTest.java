package net.suevern.vokabel.school;

import net.suevern.vokabel.entity.SchoolClass;
import net.suevern.vokabel.repository.SchoolClassRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SchoolClassSeederTest {

    private final SchoolClassRepository repository = mock(SchoolClassRepository.class);
    private final SchoolClassSeeder seeder = new SchoolClassSeeder(repository);

    @Test
    void insertsDefaultClassesWhenThereAreNone() {
        when(repository.count()).thenReturn(0L);

        assertTrue(seeder.seed());

        ArgumentCaptor<SchoolClass> captor = ArgumentCaptor.forClass(SchoolClass.class);
        verify(repository, times(2)).save(captor.capture());
        assertEquals(List.of("7Gb 26/27", "7R 26/27"), captor.getAllValues().stream().map(SchoolClass::getName).toList());
    }

    @Test
    void leavesExistingClassesAlone() {
        when(repository.count()).thenReturn(1L);

        assertFalse(seeder.seed());
        verify(repository, never()).save(any());
    }
}
