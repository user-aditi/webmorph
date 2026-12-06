-- Named rooms (laboratories, seminar rooms, auditorium); generated classrooms stay unnamed.
ALTER TABLE "Room" ADD COLUMN "name" TEXT;
