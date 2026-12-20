-- Only the original, unedited synthetic Daniel seed. Replays never replace edited notes.
create or replace function public.ensure_daniel_reflection_history(p_user_id uuid,p_client_id uuid)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  anchor public.sessions%rowtype;
  entry jsonb;
  sid uuid;
  started timestamptz;
  tag text;
  story constant jsonb := $story$[
  {
    "number": 1,
    "title": "The invitation",
    "notes": "Fictional session. Daniel described leaving a team lunch before anyone sat down. He wanted to understand the feeling of being in the way. We agreed to notice the moment he starts looking for an exit.",
    "structured": {
      "speakers": [
        {
          "speaker_id": "1",
          "display_name": "Therapist"
        },
        {
          "speaker_id": "2",
          "display_name": "Daniel Reed — Sample"
        }
      ],
      "items": [
        {
          "speaker_id": "2",
          "start_time": "00:00:00.000",
          "text": "I took my sandwich back to my desk. There were chairs, but I felt in the way."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:10.000",
          "text": "Could you try sitting down for five minutes next time?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:20.000",
          "text": "I suppose. I was hoping to understand why even walking over feels so awful."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:30.000",
          "text": "What happens just before you turn away?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:40.000",
          "text": "My face gets hot and I look for a reason to leave."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:50.000",
          "text": "Would it help to notice that moment together before deciding what to do?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:01:00.000",
          "text": "Yes. That feels possible."
        }
      ]
    },
    "text": "[00:00:00.000] Daniel Reed — Sample: I took my sandwich back to my desk. There were chairs, but I felt in the way.\n[00:00:10.000] Therapist: Could you try sitting down for five minutes next time?\n[00:00:20.000] Daniel Reed — Sample: I suppose. I was hoping to understand why even walking over feels so awful.\n[00:00:30.000] Therapist: What happens just before you turn away?\n[00:00:40.000] Daniel Reed — Sample: My face gets hot and I look for a reason to leave.\n[00:00:50.000] Therapist: Would it help to notice that moment together before deciding what to do?\n[00:01:00.000] Daniel Reed — Sample: Yes. That feels possible."
  },
  {
    "number": 2,
    "title": "Getting it right",
    "notes": "Fictional session. An invitation to a leaving drink brought up a fear of being tolerated. Daniel noticed he was also trying to get therapy right. We agreed to revisit the pressure he feels here.",
    "structured": {
      "speakers": [
        {
          "speaker_id": "1",
          "display_name": "Therapist"
        },
        {
          "speaker_id": "2",
          "display_name": "Daniel Reed — Sample"
        }
      ],
      "items": [
        {
          "speaker_id": "2",
          "start_time": "00:00:00.000",
          "text": "I said I had a train to catch. No one asked me to stay."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:10.000",
          "text": "What did their silence mean to you?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:20.000",
          "text": "That they were relieved. I know I should have stayed longer."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:30.000",
          "text": "Shall we make a list of easier situations to start with?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:40.000",
          "text": "I am already trying to give you the right answer. It is like being back at work."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:50.000",
          "text": "I moved on to a list. What was that like for you just then?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:01:00.000",
          "text": "Like I had failed the first task. I would like to talk about that next week."
        }
      ]
    },
    "text": "[00:00:00.000] Daniel Reed — Sample: I said I had a train to catch. No one asked me to stay.\n[00:00:10.000] Therapist: What did their silence mean to you?\n[00:00:20.000] Daniel Reed — Sample: That they were relieved. I know I should have stayed longer.\n[00:00:30.000] Therapist: Shall we make a list of easier situations to start with?\n[00:00:40.000] Daniel Reed — Sample: I am already trying to give you the right answer. It is like being back at work.\n[00:00:50.000] Therapist: I moved on to a list. What was that like for you just then?\n[00:01:00.000] Daniel Reed — Sample: Like I had failed the first task. I would like to talk about that next week."
  },
  {
    "number": 3,
    "title": "Slowing down",
    "notes": "Fictional session. Daniel revisited feeling assessed. The therapist acknowledged moving ahead. They stayed with the silence and Daniel distinguished wanting company from feeling obliged to perform.",
    "structured": {
      "speakers": [
        {
          "speaker_id": "1",
          "display_name": "Therapist"
        },
        {
          "speaker_id": "2",
          "display_name": "Daniel Reed — Sample"
        }
      ],
      "items": [
        {
          "speaker_id": "2",
          "start_time": "00:00:00.000",
          "text": "I nearly cancelled. I thought you would ask how many times I stayed."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:10.000",
          "text": "Last week I went straight to a list. I wonder if I got ahead of you."
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:20.000",
          "text": "Yes. Even now I am waiting for the next question."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:30.000",
          "text": "We can take our time."
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:40.000",
          "text": "I was about to fill that silence. I do that at lunch too."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:50.000",
          "text": "What do you notice as you let the silence be here?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:01:00.000",
          "text": "I actually want to be with people. I just do not want to have to entertain them."
        }
      ]
    },
    "text": "[00:00:00.000] Daniel Reed — Sample: I nearly cancelled. I thought you would ask how many times I stayed.\n[00:00:10.000] Therapist: Last week I went straight to a list. I wonder if I got ahead of you.\n[00:00:20.000] Daniel Reed — Sample: Yes. Even now I am waiting for the next question.\n[00:00:30.000] Therapist: We can take our time.\n[00:00:40.000] Daniel Reed — Sample: I was about to fill that silence. I do that at lunch too.\n[00:00:50.000] Therapist: What do you notice as you let the silence be here?\n[00:01:00.000] Daniel Reed — Sample: I actually want to be with people. I just do not want to have to entertain them."
  },
  {
    "number": 4,
    "title": "Making room for choice",
    "notes": "Fictional session. Daniel stayed briefly in the kitchen with a colleague and identified having a choice as important. He declined a target and asked to consider a small experiment next time.",
    "structured": {
      "speakers": [
        {
          "speaker_id": "1",
          "display_name": "Therapist"
        },
        {
          "speaker_id": "2",
          "display_name": "Daniel Reed — Sample"
        }
      ],
      "items": [
        {
          "speaker_id": "2",
          "start_time": "00:00:00.000",
          "text": "I stayed in the kitchen while the kettle boiled. We hardly spoke."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:10.000",
          "text": "What made it possible to stay this time?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:20.000",
          "text": "I could leave whenever I liked. I was not timing myself."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:30.000",
          "text": "What was it like to be quiet with someone there?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:40.000",
          "text": "Easier than I thought. I do not want every lunch to become a test though."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:50.000",
          "text": "How would you like us to use this next week?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:01:00.000",
          "text": "Maybe think of one small thing I could try. I want to choose it myself."
        }
      ]
    },
    "text": "[00:00:00.000] Daniel Reed — Sample: I stayed in the kitchen while the kettle boiled. We hardly spoke.\n[00:00:10.000] Therapist: What made it possible to stay this time?\n[00:00:20.000] Daniel Reed — Sample: I could leave whenever I liked. I was not timing myself.\n[00:00:30.000] Therapist: What was it like to be quiet with someone there?\n[00:00:40.000] Daniel Reed — Sample: Easier than I thought. I do not want every lunch to become a test though.\n[00:00:50.000] Therapist: How would you like us to use this next week?\n[00:01:00.000] Daniel Reed — Sample: Maybe think of one small thing I could try. I want to choose it myself."
  },
  {
    "number": 5,
    "title": "Choosing an experiment",
    "notes": "Fictional session. Daniel linked predictions of rejection to leaving early. The therapist asked what would be manageable. Daniel proposed coffee with a colleague for twenty minutes. Review the experience together.",
    "structured": {
      "speakers": [
        {
          "speaker_id": "1",
          "display_name": "Therapist"
        },
        {
          "speaker_id": "2",
          "display_name": "Daniel Reed — Sample"
        }
      ],
      "items": [
        {
          "speaker_id": "2",
          "start_time": "00:00:00.000",
          "text": "I usually decide they are not interested before anything has really happened."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:10.000",
          "text": "What do you tend to do once that prediction shows up?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:20.000",
          "text": "I make an excuse and leave, or I do not go in the first place."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:30.000",
          "text": "So the prediction never gets much of a test."
        },
        {
          "speaker_id": "2",
          "start_time": "00:00:40.000",
          "text": "No. I suppose I only collect evidence that I escaped it."
        },
        {
          "speaker_id": "1",
          "start_time": "00:00:50.000",
          "text": "What would be small enough to test without making this an ordeal?"
        },
        {
          "speaker_id": "2",
          "start_time": "00:01:00.000",
          "text": "A coffee with someone from work. Twenty minutes, maybe."
        }
      ]
    },
    "text": "[00:00:00.000] Daniel Reed — Sample: I usually decide they are not interested before anything has really happened.\n[00:00:10.000] Therapist: What do you tend to do once that prediction shows up?\n[00:00:20.000] Daniel Reed — Sample: I make an excuse and leave, or I do not go in the first place.\n[00:00:30.000] Therapist: So the prediction never gets much of a test.\n[00:00:40.000] Daniel Reed — Sample: No. I suppose I only collect evidence that I escaped it.\n[00:00:50.000] Therapist: What would be small enough to test without making this an ordeal?\n[00:01:00.000] Daniel Reed — Sample: A coffee with someone from work. Twenty minutes, maybe."
  }
]$story$::jsonb;
begin
  if not public.is_sample_client(p_user_id,p_client_id) then return 0; end if;
  perform 1 from public.clients where id=p_client_id and user_id=p_user_id
    and reference='SAMPLE-003' and email='daniel.sample@example.invalid'
    and display_name='Daniel Reed — Sample' and not archived for update;
  if not found then return 0; end if;

  select s.* into anchor from public.sessions s
    join public.zoom_transcripts z on z.session_ref=s.id::text and z.client_id=s.client_id and z.therapist_user_id=s.user_id
    where s.client_id=p_client_id and s.user_id=p_user_id and z.source='sample_zoom_my_notes'
      and z.zoom_note_id='SAMPLE-NOTE-DANIEL-001' and z.deleted_at is null
      and coalesce(z.source_review->>'state','') not in ('needs_review','separated')
      and replace(z.original_transcript,chr(92)||'n',chr(10))=story->4->>'text'
      and s.status='in_progress' and s.notes_status='draft' and s.version=1 and s.legacy_ref is null
      and s.notes='Working notes: review confidence ladder and agree one manageable social experiment before next session.'
      and not exists(select 1 from public.zoom_transcripts other where other.session_ref=s.id::text and other.id<>z.id)
    for update of s,z;
  if not found then return 0; end if;
  if exists(select 1 from public.sessions where user_id=p_user_id and client_id=p_client_id and legacy_ref like 'SAMPLE-DANIEL-PRACTICE-%')
    or exists(select 1 from public.zoom_transcripts where therapist_user_id=p_user_id and zoom_note_id like 'SAMPLE-NOTE-PRACTICE-DANIEL-%')
  then return 0; end if;

  -- Preserve the existing session ID and its links to the worked example.
  update public.sessions set notes=story->4->>'notes',status='completed',workflow_status='no_further_action',
    notes_status='saved',version=version+1,completed_at=anchor.occurred_at,ended_at=anchor.occurred_at,
    updated_at=now(),legacy_ref='SAMPLE-DANIEL-PRACTICE-5' where id=anchor.id;
  for entry in select value from jsonb_array_elements(story) where (value->>'number')::int<5 loop
    tag:=entry->>'number';
    started:=anchor.occurred_at-(5-tag::int)*interval '7 days';
    insert into public.sessions(user_id,client_id,occurred_at,ended_at,completed_at,status,workflow_status,notes,notes_status,legacy_ref)
      values(p_user_id,p_client_id,started,started+interval '50 minutes',started+interval '50 minutes','completed',
        'no_further_action',entry->>'notes','saved','SAMPLE-DANIEL-PRACTICE-'||tag) returning id into sid;
    insert into public.zoom_transcripts(therapist_user_id,client_id,session_ref,zoom_note_id,zoom_meeting_id,
      original_format,original_transcript,structured_transcript,zoom_generated_summary,source,source_title,
      source_occurred_at,status,source_retention)
    values(p_user_id,p_client_id,sid::text,'SAMPLE-NOTE-PRACTICE-DANIEL-'||tag,'sample-practice-daniel-'||tag,
      'JSON',entry->>'text',entry->'structured',entry->>'notes','sample_zoom_my_notes',
      'Daniel Reed — Sample · '||(entry->>'title'),started,'ready','keep_until_review');
  end loop;
  return 5;
end $$;
revoke all on function public.ensure_daniel_reflection_history(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ensure_daniel_reflection_history(uuid,uuid) to service_role;
do $$
declare c record;
begin
  for c in select sc.user_id,sc.client_id from private.sample_clients sc
    join public.clients cl on cl.id=sc.client_id and cl.user_id=sc.user_id
    where cl.reference='SAMPLE-003' and not cl.archived
  loop
    perform public.ensure_daniel_reflection_history(c.user_id,c.client_id);
  end loop;
end $$;
