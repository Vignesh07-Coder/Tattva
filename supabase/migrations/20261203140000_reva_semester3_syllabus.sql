-- REVA University, semester 3 syllabus (docs/MVP.md, Phase 3). Transcribed from
-- the course pages on 2026-12-03 and not yet checked against an official scheme.
-- Two subjects have no syllabus yet, so they have no entries. Adds rows only.

insert into public.exams (slug, category, title, institution, semester) values
  ('reva-s3-data-structures', 'semester', 'Data Structures (B25CS0301)', 'REVA University', 3),
  ('reva-s3-dbms', 'semester', 'Database Management Systems (B25CS0302)', 'REVA University', 3),
  ('reva-s3-coa', 'semester', 'Computer Organization and Architecture (B25CS0303)', 'REVA University', 3),
  ('reva-s3-discrete-maths', 'semester', 'Discrete Mathematics & Graph Theory', 'REVA University', 3),
  ('reva-s3-oop-cpp', 'semester', 'Object Oriented Programming using C++', 'REVA University', 3)
on conflict (slug) do nothing;

insert into public.exam_entries (exam_id, section, position, syllabus_text)
select e.id, v.section, v.position, v.syllabus_text
from public.exams e, (values
  ('Unit 1: Dynamic Memory & Structures', 1, 'Pointer variables, pointer arithmetic, null and generic pointers, pointer-to-pointer'),
  ('Unit 1: Dynamic Memory & Structures', 2, 'Dynamic memory allocation (malloc, calloc, realloc, free), dangling pointers, safe patterns, dynamic arrays'),
  ('Unit 1: Dynamic Memory & Structures', 3, 'Structures in C: nested structures, arrays of structures, self-referential structures'),
  ('Unit 1: Dynamic Memory & Structures', 4, 'Introduction to ADTs and classification of data structures'),
  ('Unit 2: Linked Lists', 5, 'Singly linked lists (with and without header node)'),
  ('Unit 2: Linked Lists', 6, 'Circular singly linked lists'),
  ('Unit 2: Linked Lists', 7, 'Doubly linked lists (with and without header)'),
  ('Unit 2: Linked Lists', 8, 'Linked list operations: insertion, deletion, traversal, search, concatenation, reversal'),
  ('Unit 3: Stacks & Queues', 9, 'Stack ADT: array (dynamic) and linked representations, push, pop, overflow and underflow'),
  ('Unit 3: Stacks & Queues', 10, 'Stack applications: infix to postfix conversion, postfix evaluation'),
  ('Unit 3: Stacks & Queues', 11, 'Queue ADT: circular array and linked implementations'),
  ('Unit 3: Stacks & Queues', 12, 'Priority queue basics and scheduling examples'),
  ('Unit 4: Trees & Graphs', 13, 'Tree terminology and binary trees'),
  ('Unit 4: Trees & Graphs', 14, 'Binary Search Trees (array and linked): insert, search, delete, traversals'),
  ('Unit 4: Trees & Graphs', 15, 'BST applications, complexity analysis, AVL trees'),
  ('Unit 4: Trees & Graphs', 16, 'Graphs: terminology, types, adjacency matrix and list, BFS and DFS overview')
) as v (section, position, syllabus_text)
where e.slug = 'reva-s3-data-structures'
on conflict (exam_id, position) do nothing;

insert into public.exam_entries (exam_id, section, position, syllabus_text)
select e.id, v.section, v.position, v.syllabus_text
from public.exams e, (values
  ('Unit 1: Introduction to Databases & Conceptual Modelling', 1, 'Introduction to databases and characteristics of the database approach'),
  ('Unit 1: Introduction to Databases & Conceptual Modelling', 2, 'Data models, schemas, instances, database languages and interfaces'),
  ('Unit 1: Introduction to Databases & Conceptual Modelling', 3, 'High-level conceptual data models for database design'),
  ('Unit 1: Introduction to Databases & Conceptual Modelling', 4, 'ER model: entity types, attributes, keys, relationship types, weak entity types'),
  ('Unit 2: ER Modelling & MySQL Fundamentals', 5, 'ER diagrams and mapping cardinalities'),
  ('Unit 2: ER Modelling & MySQL Fundamentals', 6, 'Enhanced ER model, specialization and generalization'),
  ('Unit 2: ER Modelling & MySQL Fundamentals', 7, 'Relational database design from ER models, reduction of ER models to tables'),
  ('Unit 2: ER Modelling & MySQL Fundamentals', 8, 'MySQL: data types, DDL and DML'),
  ('Unit 3: MySQL Data Retrieval', 9, 'Retrieving data with SELECT, restricting and sorting'),
  ('Unit 3: MySQL Data Retrieval', 10, 'Single-row functions'),
  ('Unit 3: MySQL Data Retrieval', 11, 'Joins and nested subqueries'),
  ('Unit 3: MySQL Data Retrieval', 12, 'Views'),
  ('Unit 4: Database Design Theory & Normalization', 13, 'Informal design guidelines for relation schemas'),
  ('Unit 4: Database Design Theory & Normalization', 14, 'Functional dependencies'),
  ('Unit 4: Database Design Theory & Normalization', 15, 'Normal forms: 1NF, 2NF, 3NF, BCNF')
) as v (section, position, syllabus_text)
where e.slug = 'reva-s3-dbms'
on conflict (exam_id, position) do nothing;

insert into public.exam_entries (exam_id, section, position, syllabus_text)
select e.id, v.section, v.position, v.syllabus_text
from public.exams e, (values
  ('Unit 1: Basic Structure of Computers', 1, 'Introduction to Computer Organization and Architecture, functional units of a computer'),
  ('Unit 1: Basic Structure of Computers', 2, 'Basic operational concepts, bus structures and interconnection networks'),
  ('Unit 1: Basic Structure of Computers', 3, 'Memory locations and addresses'),
  ('Unit 1: Basic Structure of Computers', 4, 'Instruction codes, computer registers, instructions and instruction cycle'),
  ('Unit 1: Basic Structure of Computers', 5, 'Addressing modes'),
  ('Unit 1: Basic Structure of Computers', 6, 'Performance measurement and evaluation (self-learning)'),
  ('Unit 2: Central Processing Unit', 7, 'CPU organization and register organization'),
  ('Unit 2: Central Processing Unit', 8, 'Arithmetic and Logic Unit, micro-operations and control functions'),
  ('Unit 2: Central Processing Unit', 9, 'Hardwired and microprogrammed control units'),
  ('Unit 2: Central Processing Unit', 10, 'Instruction pipelining, pipeline hazards and solutions'),
  ('Unit 2: Central Processing Unit', 11, 'RISC and CISC architectures (self-learning)'),
  ('Unit 3: Memory Organization', 12, 'Memory hierarchy'),
  ('Unit 3: Memory Organization', 13, 'Cache memory organization, mapping techniques (direct, associative, set associative), numerical problems'),
  ('Unit 3: Memory Organization', 14, 'Virtual memory and memory management techniques'),
  ('Unit 3: Memory Organization', 15, 'Main memory organization, secondary storage devices, associative memory'),
  ('Unit 3: Memory Organization', 16, 'Performance of memory systems (self-learning)'),
  ('Unit 4: Input/Output Organization and Parallel Processing', 17, 'Input/output interface, peripheral devices and controllers'),
  ('Unit 4: Input/Output Organization and Parallel Processing', 18, 'Programmed I/O, interrupt-driven I/O, Direct Memory Access'),
  ('Unit 4: Input/Output Organization and Parallel Processing', 19, 'Interrupt handling mechanisms'),
  ('Unit 4: Input/Output Organization and Parallel Processing', 20, 'Multiprocessor systems, parallel processing, Flynn''s classification, multicore processors'),
  ('Unit 4: Input/Output Organization and Parallel Processing', 21, 'Recent trends in computer architecture (self-learning)')
) as v (section, position, syllabus_text)
where e.slug = 'reva-s3-coa'
on conflict (exam_id, position) do nothing;
