from django.db import migrations

def link_initial_attachments(apps, schema_editor):
    SupportTicket = apps.get_model('support', 'SupportTicket')
    TicketMessage = apps.get_model('support', 'TicketMessage')
    TicketAttachment = apps.get_model('support', 'TicketAttachment')

    for ticket in SupportTicket.objects.all():
        unlinked = ticket.attachments.filter(message__isnull=True)
        if not unlinked.exists():
            continue

        # Look for an initial message from the customer
        initial_msg = ticket.messages.filter(sender=ticket.customer, is_bot=False).order_by('created_at').first()
        if not initial_msg:
            # Create the initial customer message
            msg_text = (ticket.description or ticket.title or f"Support Ticket #{ticket.ticket_number}").strip()
            initial_msg = TicketMessage.objects.create(
                ticket=ticket,
                sender=ticket.customer,
                message=msg_text,
                is_bot=False,
                created_at=ticket.created_at
            )

        # Link all unlinked attachments to this message
        for att in unlinked:
            att.message = initial_msg
            att.save(update_fields=['message'])

def reverse_func(apps, schema_editor):
    pass

class Migration(migrations.Migration):
    dependencies = [
        ('support', '0002_alter_ticketattachment_image'),
    ]

    operations = [
        migrations.RunPython(link_initial_attachments, reverse_func),
    ]
