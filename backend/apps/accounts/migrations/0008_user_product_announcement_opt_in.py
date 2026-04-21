# Generated manually for product / maintenance announcement opt-in.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0007_alter_user_auth_provider"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="product_announcement_opt_in",
            field=models.BooleanField(
                db_column="product_announcement_opt_in",
                default=False,
                help_text="User opted in to rare product / maintenance emails (separate from booking transactional mail).",
            ),
        ),
    ]
