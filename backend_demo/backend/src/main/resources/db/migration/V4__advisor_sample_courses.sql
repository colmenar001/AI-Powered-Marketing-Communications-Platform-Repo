-- Sample course catalog entries so the advisor chatbot can be demonstrated.
-- They are labelled "sample" on purpose: the department replaces them with the official catalog text
-- (Knowledge base screen, signed in as the Admin). The chatbot tells the person when it used a sample entry.
INSERT INTO kb_chunk (source, heading, text, audience, category) VALUES
 ('sample', 'CIS 111 Introduction to Programming', 'SAMPLE ENTRY. 3 credits. Prerequisites: none. Typically taken in the first year.', 'student', 'Course prerequisites'),
 ('sample', 'CIS 212 Data Structures', 'SAMPLE ENTRY. 3 credits. Prerequisite: CIS 111 with a C or better. Typically taken in the sophomore year.', 'student', 'Course prerequisites'),
 ('sample', 'CIS 355 Database Systems', 'SAMPLE ENTRY. 3 credits. Prerequisite: CIS 212. Typically taken in the junior year.', 'student', 'Course prerequisites'),
 ('sample', 'CIS 360 Software Engineering', 'SAMPLE ENTRY. 3 credits. Prerequisite: CIS 212. Typically taken in the junior year.', 'student', 'Course prerequisites'),
 ('sample', 'CIS 480 Applied AI', 'SAMPLE ENTRY. 3 credits. Prerequisites: CIS 212 and CIS 355. Typically taken in the junior or senior year.', 'student', 'Course prerequisites'),
 ('sample', 'CIS 457 Senior Design', 'SAMPLE ENTRY. 3 credits. Prerequisites: CIS 360 and senior standing. Taken in the senior year.', 'student', 'Course prerequisites');
