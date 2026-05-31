# Generated for inventory catalog hubs
from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0005_create_amenity_tables_sqlite_if_missing"),
    ]

    operations = [
        migrations.AddField(
            model_name="roomtype",
            name="default_price_usd",
            field=models.DecimalField(
                blank=True,
                db_column="default_price_usd",
                decimal_places=2,
                max_digits=10,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="roomtype",
            name="description",
            field=models.TextField(blank=True, db_column="description", default=""),
        ),
        migrations.AddField(
            model_name="roomtype",
            name="default_capacity",
            field=models.IntegerField(blank=True, db_column="default_capacity", null=True),
        ),
        migrations.AddField(
            model_name="roomtype",
            name="default_area_m2",
            field=models.DecimalField(
                blank=True,
                db_column="default_area_m2",
                decimal_places=1,
                max_digits=5,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="roomtype",
            name="default_floor_number",
            field=models.IntegerField(blank=True, db_column="default_floor_number", null=True),
        ),
        migrations.AddField(
            model_name="roomtype",
            name="sort_order",
            field=models.IntegerField(db_column="sort_order", default=0),
        ),
        migrations.CreateModel(
            name="Floor",
            fields=[
                ("id", models.BigAutoField(primary_key=True, serialize=False)),
                ("floor_number", models.IntegerField(db_column="floor_number")),
                ("label", models.CharField(db_column="label", max_length=100)),
                ("is_active", models.BooleanField(db_column="is_active", default=True)),
                ("sort_order", models.IntegerField(db_column="sort_order", default=0)),
                (
                    "building",
                    models.ForeignKey(
                        db_column="building_id",
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="floors",
                        to="rooms.building",
                    ),
                ),
            ],
            options={
                "db_table": "building_floors",
                "ordering": ["building_id", "sort_order", "floor_number"],
            },
        ),
        migrations.AddConstraint(
            model_name="floor",
            constraint=models.UniqueConstraint(
                fields=("building", "floor_number"),
                name="uniq_building_floor_number",
            ),
        ),
    ]
