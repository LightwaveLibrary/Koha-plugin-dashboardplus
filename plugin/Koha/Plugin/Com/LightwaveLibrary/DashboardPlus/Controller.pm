package Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Controller;

use Modern::Perl;
use Mojo::Base 'Mojolicious::Controller';

use C4::Context;
use Try::Tiny;

use Koha::Plugin::Com::LightwaveLibrary::DashboardPlus;
use Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Stats;

=head2 circulation_today

Today's checkouts, renewals and checkins for every library, counted from the
statistics table. Libraries with no activity are listed with zeros.

=cut

sub circulation_today {
    my $c = shift->openapi->valid_input or return;

    return try {
        my $rows = C4::Context->dbh->selectall_arrayref(
            q{
                SELECT b.branchcode,
                       b.branchname,
                       COALESCE( SUM( s.type = 'issue'  ), 0 ) AS checkouts,
                       COALESCE( SUM( s.type = 'renew'  ), 0 ) AS renewals,
                       COALESCE( SUM( s.type = 'return' ), 0 ) AS checkins
                  FROM branches b
             LEFT JOIN statistics s
                    ON s.branch = b.branchcode
                   AND s.datetime >= CURDATE()
                   AND s.datetime <  CURDATE() + INTERVAL 1 DAY
              GROUP BY b.branchcode, b.branchname
              ORDER BY b.branchname
            },
            { Slice => {} }
        );

        my @libraries = map {
            my $r = $_;
            my %n = map { $_ => 0 + $r->{$_} } qw(checkouts renewals checkins);
            {
                library_id => $r->{branchcode},
                name       => $r->{branchname},
                %n,
                total => $n{checkouts} + $n{renewals} + $n{checkins},
            }
        } @$rows;

        return $c->render( status => 200, openapi => { libraries => \@libraries } );
    }
    catch {
        $c->unhandled_exception($_);
    };
}

=head2 extras

The numbers for the "More Details" pop-up: every widget turned on in the plugin's
settings. A widget whose query fails comes back as { error => 1 } so the rest
still show.

=cut

sub extras {
    my $c = shift->openapi->valid_input or return;

    return try {
        my $plugin = Koha::Plugin::Com::LightwaveLibrary::DashboardPlus->new;
        my $dbh    = C4::Context->dbh;
        my $stats  = 'Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Stats';

        my $libraries = $dbh->selectall_arrayref(
            q{SELECT branchcode AS library_id, branchname AS name FROM branches ORDER BY branchname},
            { Slice => {} }
        );

        my ( undef, undef, undef, $day, $month, $year ) = localtime;
        my $school_year_start = $stats->can('school_year_start')
            ->( $plugin->setting('school_year_start'), [ $year + 1900, $month + 1, $day ] );

        my %widgets;
        for my $name ( @{ $plugin->enabled_widgets } ) {
            my @args = $name eq 'patrons' ? ($school_year_start) : ();
            my $data = eval { $stats->can($name)->( $dbh, @args ) };
            if ($@) {
                warn "DashboardPlus: $name failed: $@";
                $data = { error => 1 };
            }
            $widgets{$name} = $data;
        }

        return $c->render(
            status  => 200,
            openapi => {
                libraries         => $libraries,
                school_year_start => $school_year_start,
                widgets           => \%widgets,
            }
        );
    }
    catch {
        $c->unhandled_exception($_);
    };
}

1;
